/* سلك الشرارة — screens, the mouse and the keys, the coach, sound, saves and statistics
 * around the pure engine (engine.js) and the drawing (art.js). Kit.dda sets the track
 * width, the speed of the moving parts and the lantern spacing at every level start. */
(function () {
  'use strict';
  var Kit = window.Kit, SH = window.SH, A = SH.art, J = Kit.juice;
  var W = SH.W, H = SH.H, PER = 6;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }

  var canvas = $('game');
  var pic = null, picFor = null;
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { pic = null; } });
  var ctx = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 3.2 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('steady-hand');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = SH.loadSave(store.get('save', null));
  // A new class at a shared PC starts from the first wire again (the stars stay).
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('steady-hand', { id: 'main', start: 0.25, target: 0.7 });

  /* ------------------------------------------------------------ state */
  var screen = 'title', idx = 0, world = null, roundOpen = false, celebrate = 0, cardT = 0, settled = null;
  var input = { x: -999, y: -999, inside: false, kx: 0, ky: 0 };
  var trail = [], popups = [], flash = 0, dropT = -9, coach = 0;
  var demo = null;

  function levelId(i) { return Math.floor(i / PER) + 1 + '-' + (i % PER + 1); }
  function worldOf(i) { return SH.WORLDS[Math.floor(i / PER)]; }
  function nextLevel() {
    if (fresh) return 0;
    var open = SH.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return Math.min(open, save.last);
  }
  function skinColor() { for (var i = 0; i < SH.SKINS.length; i++) if (SH.SKINS[i].id === save.skin) return SH.SKINS[i].color; return '#ffe14d'; }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', skins: 'scrSkins', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = s !== 'play';
    if (s !== 'play') canvas.style.cursor = '';
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'skins') paintSkins();
    if (s === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    $('playLabel').textContent = 'المرحلة ' + levelId(nextLevel());
    $('titleStars').textContent = SH.totalStars(save) + '⭐';
    $('skinsNew').hidden = !newSkin();
  }
  function newSkin() {
    var t = SH.totalStars(save), seen = store.get('skinsSeen', 0);
    for (var i = 0; i < SH.SKINS.length; i++) if (SH.SKINS[i].need > seen && SH.SKINS[i].need <= t) return true;
    return false;
  }
  function paintMap() {
    var open = SH.unlocked(save), html = '';
    $('mapStars').textContent = SH.totalStars(save) + '⭐';
    for (var w = 0; w < SH.WORLDS.length; w++) {
      html += '<div class="world"><h3><i style="background:' + SH.WORLDS[w].color + '"></i>' + SH.WORLDS[w].name + '</h3><div class="lv">';
      for (var j = 0; j < PER; j++) {
        var i = w * PER + j, st = save.stars[i];
        html += '<button type="button" class="lvl' + (i === idx ? ' cur' : '') + '" data-level="' + i + '"' + (i > open ? ' disabled' : '') + '>' +
          '<span dir="ltr">' + (i > open ? '🔒' : levelId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('worlds').innerHTML = html;
  }
  function paintSkins() {
    var t = SH.totalStars(save), html = '';
    store.set('skinsSeen', t);
    $('skinsStars').textContent = t + '⭐';
    for (var i = 0; i < SH.SKINS.length; i++) {
      var s = SH.SKINS[i], open = t >= s.need;
      var bg = s.color === 'rainbow' ? 'conic-gradient(#ff5e5e,#ffe14d,#5dffb0,#59d8ff,#c59bff,#ff5e5e)' : s.color;
      html += '<button type="button" class="skin' + (save.skin === s.id ? ' on' : '') + '" data-skin="' + s.id + '"' + (open ? '' : ' disabled') + '>' +
        '<i style="background:' + bg + ';color:' + (s.color === 'rainbow' ? '#fff' : s.color) + '"></i><span>' + (open ? (save.skin === s.id ? '✓' : 'اختر') : '🔒 ' + LTR(s.need + '⭐')) + '</span></button>';
    }
    $('skins').innerHTML = html;
  }

  /* ------------------------------------------------------------ a level */
  function start(i) {
    closeRound();
    idx = Kit.clamp(i, 0, SH.LEVELS.length - 1);
    save.last = idx;
    var L = SH.build(SH.LEVELS[idx], SH.params(dda.level));
    world = SH.create(L);
    pic = null; trail.length = 0; popups.length = 0; fx.clear(); celebrate = 0; settled = null; flash = 0; dropT = -9;
    coach = !save.coach && idx === 0 ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round('L' + (idx + 1));
    Kit.track.tier(dda.tier);
    Kit.keys.reset();
    setScreen('play');
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle() {
    if (!roundOpen) return;
    roundOpen = false;
    var st = SH.stars(world.touches), got = world.flies.filter(Boolean).length;
    Kit.stats.end('win', st);
    dda.result(world.touches === 0 ? 1 : world.touches <= 2 ? 0.7 : world.touches <= 5 ? 0.4 : 0.15);
    settled = { stars: st, flies: got, time: world.clock, touches: world.touches, news: SH.record(save, idx, { stars: st, flies: got, time: Math.max(0.1, world.clock) }) };
    if (coach) endCoach();
    fresh = false;
    persist();
  }
  function endCoach() { coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled;
    $('resTitle').textContent = r.stars === 3 ? 'بلا أي لمسة! 🌟' : r.stars === 2 ? 'أضأت المصباح! 💡' : 'وصلت! أحسنت 💡';
    $('resSub').textContent = worldOf(idx).name + ' · ' + LTR(levelId(idx)) + ' · ' + SH.LEVELS[idx].name;
    var stars = $('resStars').children;
    for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
    $('resTouch').textContent = String(r.touches);
    $('resTime').textContent = r.time.toFixed(1);
    $('resFlies').textContent = r.flies + '/' + SH.LEVELS[idx].flies.length;
    var news = '';
    if (r.news.skin) news = 'شرارة جديدة! ✨';
    else if (r.news.opened >= 0 && r.news.opened % PER === 0) news = 'عالم جديد: ' + worldOf(r.news.opened).name + '!';
    else if (r.news.newBest) news = 'أسرع من قبل! ⏱';
    $('resNews').hidden = !news;
    $('resNews').textContent = news;
    $('resNext').hidden = idx >= SH.LEVELS.length - 1;
    $('resAgain').textContent = r.stars < 3 ? '↻ حاول بلا لمس' : '↻ مرة أخرى';
    cardT = 0;
    setScreen('result');
    if (J) for (var s = 1; s <= r.stars; s++) J.star(s);
  }

  function pause() {
    if (screen !== 'play') return;
    if (world) SH.drop(world, 'pause');
    Kit.keys.reset();
    setScreen('pause');
  }
  function resume() { if (screen === 'pause') setScreen('play'); }
  function toMap() { closeRound(); setScreen('map'); }
  Kit.lifecycle({ pause: pause, reset: function () { input.inside = false; if (world) SH.drop(world, 'focus'); } });

  /* ------------------------------------------------------------ input */
  function point(e) {
    var p = view.toLogical(e.clientX, e.clientY);
    input.x = p.x; input.y = p.y;
  }
  canvas.addEventListener('pointermove', function (e) { point(e); input.inside = e.pointerType !== 'touch' || e.buttons > 0 || e.pressure > 0; });
  canvas.addEventListener('pointerdown', function (e) { point(e); input.inside = true; });
  canvas.addEventListener('pointerup', function (e) { if (e.pointerType === 'touch') input.inside = false; });
  canvas.addEventListener('pointercancel', function () { input.inside = false; });
  canvas.addEventListener('pointerleave', function () { input.inside = false; });
  window.addEventListener('blur', function () { input.inside = false; });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (screen === 'map' || screen === 'skins') setScreen('title');
      else if (screen === 'result' && c === 'Escape') setScreen('map');
      return;
    }
    if (screen === 'title' && (c === 'Enter' || c === 'NumpadEnter' || c === 'Space')) { e.preventDefault(); start(nextLevel()); }
    else if (screen === 'pause' && (c === 'Space' || c === 'Enter')) { e.preventDefault(); resume(); }
    else if (screen === 'pause' && c === 'KeyR') start(idx);
    else if (screen === 'play' && c === 'KeyR') start(idx);
    else if (screen === 'result' && cardT > 0.6) {
      if (c === 'KeyR') start(idx);
      else if ((c === 'Enter' || c === 'NumpadEnter') && !$('resNext').hidden) { e.preventDefault(); start(idx + 1); }
    }
  });
  function keyDir() {
    var K = Kit.keys;
    input.kx = (K.anyDown(['ArrowRight', 'KeyD']) ? 1 : 0) - (K.anyDown(['ArrowLeft', 'KeyA']) ? 1 : 0);
    input.ky = (K.anyDown(['ArrowDown', 'KeyS']) ? 1 : 0) - (K.anyDown(['ArrowUp', 'KeyW']) ? 1 : 0);
  }

  $('btnPlay').addEventListener('click', function () { start(nextLevel()); });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setScreen('map'); });
  $('btnSkins').addEventListener('click', function () { if (J) J.tap(); setScreen('skins'); });
  $('mapBack').addEventListener('click', function () { setScreen('title'); });
  $('skinsBack').addEventListener('click', function () { setScreen('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { start(idx); });
  $('btnHome').addEventListener('click', toMap);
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
    save.skin = b.dataset.skin;
    persist();
    if (J) J.pop(0.6);
    paintSkins();
  });

  /* ------------------------------------------------------------ events → juice */
  function popup(x, y, text, color, size) {
    popups.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 30, life: 1 });
    if (popups.length > 8) popups.shift();
  }
  var OUCH = ['بززز!', 'آي!', 'أوه!', 'بززز!'];
  function handleEvents(w) {
    for (var i = 0; i < w.ev.length; i++) {
      var e = w.ev[i];
      if (e.type === 'grab') {
        if (J) J.tap();
        if (coach === 1) coach = 2;
      } else if (e.type === 'drop') {
        dropT = w.t;
      } else if (e.type === 'zap') {
        Kit.track.miss();
        shake.add(10);
        flash = 0.3;
        if (J) J.error();
        fx.burst(e.x, e.y, { count: 22, colors: ['#fff', '#ffe14d', '#ff4d9a'], speed: 320, gravity: 200, life: 0.5 });
        popup(e.x, e.y - 30, OUCH[e.touches % OUCH.length], '#ff6b9d', 34);
      } else if (e.type === 'back') {
        dropT = w.t;
        if (J) J.whoosh(0.3);
      } else if (e.type === 'lantern') {
        Kit.track.hit();
        if (J) J.chime(1);
        fx.burst(e.x, e.y, { count: 12, colors: ['#ffe680', '#fff'], speed: 160, gravity: 0, life: 0.5 });
        if (coach === 2) endCoach();
      } else if (e.type === 'fly') {
        if (J) J.coin(e.got);
        fx.burst(e.x, e.y, { count: 14, colors: ['#d7ff6a', '#b8ff5a', '#fff'], speed: 200, gravity: 0, life: 0.6 });
        popup(e.x, e.y - 24, '+🐞', '#d7ff6a', 28);
      } else if (e.type === 'win') {
        celebrate = 1.7;
        if (J) J.levelUp();
        var L = w.L;
        fx.burst(L.end.x, L.end.y - 20, { count: 60, colors: ['#ffe14d', '#3df0ff', '#ff6b9d', '#5dffb0', '#fff'], speed: 420, gravity: 300, life: 1.2 });
        popup(L.end.x, L.end.y - 70, w.touches === 0 ? 'بلا لمس! 🌟' : 'استيقظ المصباح! 💡', '#fff27a', 38);
        settle();
      }
    }
    w.ev.length = 0;
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    cardT += dt; // game time on the result card: a held key cannot skip it, however slow the PC
    if (screen === 'title' || screen === 'map' || screen === 'skins') { stepDemo(dt); return; }
    if (screen !== 'play' || !world) return;
    keyDir();
    if (!world.done) {
      SH.step(world, dt, input);
      if (world.state === 'zap' || coach) Kit.stats.busy();
    } else {
      world.t += dt;
      celebrate -= dt;
      Kit.stats.busy();
      if (celebrate <= 0 && settled) showResult();
    }
    handleEvents(world);
    var cur = world.state === 'held' ? 'none' : 'crosshair';
    if (canvas.style.cursor !== cur) canvas.style.cursor = cur;
    if (world.state === 'held' && !Kit.motion.reduced()) {
      trail.push({ x: world.x, y: world.y, life: 0.35 });
      if (trail.length > 24) trail.shift();
    }
    for (var i = trail.length - 1; i >= 0; i--) { trail[i].life -= dt; if (trail[i].life <= 0) trail.splice(i, 1); }
    for (var p = popups.length - 1; p >= 0; p--) { popups[p].life -= dt; popups[p].y -= 30 * dt; if (popups[p].life <= 0) popups.splice(p, 1); }
    fx.update(dt);
    shake.update(dt);
    if (flash > 0) flash -= dt;
    Kit.keys.endFrame();
  }

  // The title shows level 1 with a spark that walks itself to the lamp.
  function stepDemo(dt) {
    if (!demo || demo.w.done && demo.w.t > demo.end + 1.2) {
      var L = SH.build(SH.LEVELS[0], SH.params(0.3));
      demo = { w: SH.create(L), pic: null, s: 0, end: 0 };
    }
    var w = demo.w;
    if (!w.done) {
      demo.s = Math.min(w.L.len, demo.s + 170 * dt);
      var p = SH.at(w.L, demo.s), u = Math.sin(w.t * 2) * 18;
      SH.step(w, dt, { x: p.x + p.nx * u, y: p.y + p.ny * u, inside: true });
      if (w.done) demo.end = w.t;
    } else w.t += dt;
    w.ev.length = 0;
  }

  function picture(L, wd) {
    var k = Kit.clamp(view.scale * view.dpr, 0.5, 2);
    if (!pic || picFor !== L) { pic = A.trackPicture(L, wd, k); picFor = L; }
    return pic;
  }

  function render() {
    var c = ctx;
    if (screen === 'title' || screen === 'map' || screen === 'skins') {
      if (!demo) stepDemo(0);
      drawScene(c, demo.w, SH.WORLDS[0], false);
      return;
    }
    if (!world) return;
    c.save();
    c.translate(shake.x, shake.y);
    drawScene(c, world, worldOf(idx), true);
    c.restore();
    if (flash > 0) { c.fillStyle = 'rgba(255,77,154,' + flash * 0.4 + ')'; c.fillRect(0, 0, W, H); }
    drawHud(c);
  }

  function drawScene(c, w, wd, live) {
    var L = w.L;
    c.drawImage(picture(L, wd), 0, 0, W, H);
    A.pulses(c, w, wd);
    A.lanterns(c, L, w.cp, w.t);
    A.flies(c, L, w.flies, w.t);
    A.parts(c, w, w.t);
    A.lamp(c, L.end.x, L.end.y, w.t, w.done);
    if (live) {
      for (var i = 0; i < trail.length; i++) {
        var tr = trail[i];
        c.globalAlpha = tr.life / 0.35 * 0.5;
        c.fillStyle = skinColor() === 'rainbow' ? 'hsl(' + (i * 15) + ',100%,65%)' : skinColor();
        c.beginPath(); c.arc(tr.x, tr.y, 4 + i * 0.25, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    }
    var mood = w.done ? 'done' : w.state;
    A.spark(c, w.x, w.y, w.t, mood, live ? skinColor() : '#ffe14d');
    if (!live) return;
    fx.draw(c);
    if (coach) drawCoach(c, w);
    else if (w.state === 'wait' && !w.done && w.t - dropT < 4 && w.started) bubble(c, w.x, w.y - 44, 'خذ الشرارة 👆', '#fff');
    drawPopups(c);
  }

  function bubble(c, x, y, text, bg) {
    c.save();
    c.direction = 'rtl';
    c.font = '700 24px Fredoka, sans-serif';
    c.textAlign = 'center';
    var tw = c.measureText(text).width + 30;
    x = Kit.clamp(x, tw / 2 + 8, W - tw / 2 - 8);
    y = Kit.clamp(y, 110, H - 30);
    c.fillStyle = bg; c.strokeStyle = '#141a44'; c.lineWidth = 4;
    c.beginPath(); c.roundRect(x - tw / 2, y - 22, tw, 42, 21); c.fill(); c.stroke();
    c.fillStyle = '#141a44';
    c.fillText(text, x, y + 8);
    c.restore();
  }

  function drawCoach(c, w) {
    var t = w.t;
    if (coach === 1) {
      // a hand glides onto the spark, again and again
      var k = (t % 2) / 2, e = Math.min(1, k * 1.6), hx = w.x + 140 * (1 - e), hy = w.y + 90 * (1 - e);
      c.font = '48px sans-serif'; c.textAlign = 'center';
      c.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
      c.fillText('👆', hx + 10, hy + 40);
      c.globalAlpha = 1;
      bubble(c, w.x + 40, w.y - 60, 'ضع الفأرة على الشرارة', '#ffe14d');
    } else {
      var p = SH.at(w.L, Math.min(w.L.len, w.s + 140));
      bubble(c, p.x, p.y - 64, 'امشِ معها إلى المصباح 💡', '#5dffb0');
    }
  }

  function drawPopups(c) {
    c.save();
    c.direction = 'rtl';
    c.textAlign = 'center';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      var half = c.measureText(p.text).width / 2 + 10;
      p.x = Kit.clamp(p.x, half, W - half);
      c.lineWidth = 6; c.strokeStyle = '#141a44'; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  function drawHud(c) {
    var w = world, L = w.L;
    c.save();
    c.fillStyle = 'rgba(8,10,40,0.55)';
    c.fillRect(0, 0, W, 78);
    c.direction = 'rtl';
    c.textAlign = 'right';
    c.font = '700 30px Fredoka, sans-serif';
    c.fillStyle = worldOf(idx).color;
    c.fillText(LTR(levelId(idx)) + ' · ' + SH.LEVELS[idx].name, W - 84, 50);
    c.textAlign = 'center';
    c.font = '700 28px Fredoka, sans-serif';
    c.fillStyle = w.touches ? '#ff6b9d' : '#5dffb0';
    c.fillText('⚡ ' + LTR(w.touches), 520, 50);
    c.fillStyle = '#d7ff6a';
    c.fillText('🐞 ' + LTR(w.flies.filter(Boolean).length + '/' + L.flies.length), 680, 50);
    c.fillStyle = '#fff';
    c.fillText('⏱ ' + LTR(w.clock.toFixed(1)), 840, 50);
    // progress to the lamp
    var pw = 280, px = 130, pr = Math.min(1, w.best / L.len);
    c.fillStyle = '#ffffff22'; c.beginPath(); c.roundRect(px, 30, pw, 18, 9); c.fill();
    c.fillStyle = worldOf(idx).color; c.beginPath(); c.roundRect(px + pw - Math.max(18, pw * pr), 30, Math.max(18, pw * pr), 18, 9); c.fill();
    c.font = '22px sans-serif'; c.fillText('💡', px - 16, 48);
    c.restore();
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  window.__game = {
    get state() {
      var w = world;
      return {
        screen: screen, level: idx, id: w ? levelId(idx) : '', held: !!(w && w.state === 'held'), wait: !!(w && w.state === 'wait'),
        spark: w ? { x: r1(w.x), y: r1(w.y) } : null, touches: w ? w.touches : 0, cp: w ? w.cp : 0, best: w ? r1(w.best) : 0,
        dragged: w ? r1(w.dragged) : 0, time: w ? Math.round(w.t * 1000) / 1000 : 0, clock: w ? r1(w.clock) : 0,
        done: !!(w && w.done), flies: w ? w.flies.filter(Boolean).length : 0, coach: coach, stars: settled ? settled.stars : 0,
        width: w ? w.L.hw : 0, tier: dda.tier, fx: fx.list.length,
        atStart: !!(w && !w.touches && !w.dragged && Math.hypot(w.x - w.L.start.x, w.y - w.L.start.y) < 0.5)
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    world: function () { return world; },
    point: function (x, y) { var r = canvas.getBoundingClientRect(); return { x: r.left + x * view.scale, y: r.top + y * view.scale }; },
    at: function (s) { var p = SH.at(world.L, s); return { x: p.x, y: p.y, hw: world.L.hw }; }
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();

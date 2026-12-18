/* سلك الشرارة — screens, input, sound and the frame loop around the pure engine (engine.js)
 * and the drawing (art.js). Kit.dda sets how wide the tubes are and how fast the parts move;
 * Wire Rush has a dial of its own. */
(function () {
  'use strict';
  var Kit = window.Kit, SH = window.SH, A = SH.art, J = Kit.juice;
  var W = SH.W, H = SH.H, PER = SH.PER;
  var $ = function (id) { return document.getElementById(id); };
  var LTR = function (s) { return '\u2066' + s + '\u2069'; };
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var pic = null, picFor = null;
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { pic = null; } });
  var fx = Kit.particles(), shake = Kit.shake({ decay: 3.2 });
  Kit.muteButton();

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
  var ddaRush = Kit.dda('steady-hand', { id: 'rush', start: 0.3, target: 0.6 });

  /* ------------------------------------------------------------ state */
  var screen = 'title', mode = 'level', idx = 0, world = null, rw = null, roundOpen = false;
  var celebrate = 0, cardT = 0, settled = null, overT = 0, rushEnd = null;
  var input = { x: -999, y: -999, inside: false, kx: 0, ky: 0 }, touchy = false;
  var trail = [], popups = [], flash = 0, dropT = -9, coach = 0, demo = null;
  var ghosts = {}, rec = [], recN = 0, look = [0, 0], lastX = 0, lastY = 0, hudBump = 0, crackle = 0;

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
  var SCREENS = { title: 'scrTitle', map: 'scrMap', skins: 'scrSkins', pause: 'scrPause', result: 'scrResult', over: 'scrOver' };
  function setScreen(s) {
    screen = s;
    cardT = 0;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = s !== 'play';
    if (s !== 'play') canvas.style.cursor = '';
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'skins') paintSkins();
    if (s === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    $('playLabel').textContent = 'المرحلة ' + levelId(nextLevel());
    $('titleStars').textContent = SH.totalStars(save) + '⭐';
    $('skinsNew').hidden = !newSkin();
    var open = SH.rushOpen(save);
    $('btnRush').disabled = !open;
    $('rushLabel').textContent = open ? (save.rush ? 'أفضل ' + LTR(save.rush) : 'جديد!') : '🔒 بعد ' + LTR('1-3');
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
        var i = w * PER + j, st = save.stars[i], lock = i > open;
        html += '<button type="button" class="lvl' + (i === idx ? ' cur' : '') + '" data-level="' + i + '"' + (lock ? ' disabled' : '') +
          ' aria-label="' + (lock ? 'مقفلة' : 'المرحلة ' + levelId(i) + ' ' + SH.LEVELS[i].name) + '">' +
          '<span dir="ltr">' + (lock ? '🔒' : levelId(i)) + '</span>' + (save.crown[i] ? '<em>👑</em>' : '') +
          '<small dir="ltr">' + (lock ? '' : '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st)) + '</small></button>';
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

  /* ------------------------------------------------------------ a wire */
  function resetFx() { pic = null; trail.length = 0; popups.length = 0; fx.clear(); celebrate = 0; settled = null; flash = 0; dropT = -9; hudBump = 0; rec = []; recN = 0; }
  function start(i) {
    closeRound();
    mode = 'level';
    idx = Kit.clamp(i, 0, SH.LEVELS.length - 1);
    save.last = idx;
    world = SH.create(SH.build(SH.LEVELS[idx], SH.params(dda.level)));
    rw = null;
    resetFx();
    coach = !save.coach && idx === 0 ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round('L' + (idx + 1));
    Kit.track.tier(dda.tier);
    Kit.keys.reset();
    setScreen('play');
    if (J) J.select();
  }
  function startRush() {
    if (!SH.rushOpen(save)) return;
    closeRound();
    mode = 'rush';
    rw = SH.rush(SH.params(ddaRush.level), (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    world = null;
    resetFx();
    rushEnd = null; overT = 0;
    roundOpen = true;
    Kit.stats.round('rush');
    Kit.track.tier(ddaRush.tier);
    Kit.keys.reset();
    setScreen('play');
    if (J) J.select();
  }
  function again() { if (mode === 'rush') startRush(); else start(idx); }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle() {
    if (!roundOpen) return;
    roundOpen = false;
    var w = world, st = SH.stars(w.touches), got = w.bolts.filter(Boolean).length, crown = w.clock <= w.L.par;
    Kit.stats.end('win', st);
    dda.result(w.touches === 0 ? 1 : w.touches <= 2 ? 0.7 : w.touches <= 5 ? 0.4 : 0.15);
    var hadBest = save.best[idx];
    settled = { stars: st, bolts: got, time: w.clock, touches: w.touches, crown: crown, par: w.L.par,
      news: SH.record(save, idx, { stars: st, bolts: got, time: Math.max(0.1, w.clock), crown: crown }) };
    if (!hadBest || w.clock <= save.best[idx] + 0.05 || !ghosts[idx]) ghosts[idx] = rec.slice();
    if (coach) endCoach();
    fresh = false;
    persist();
  }
  function endCoach() { coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled;
    $('resTitle').textContent = r.stars === 3 ? 'بلا أي لمسة! 🌟' : r.stars === 2 ? 'أيقظت المصباح! 💡' : 'وصلت! أحسنت 💡';
    $('resSub').textContent = worldOf(idx).name + ' · ' + LTR(levelId(idx)) + ' · ' + SH.LEVELS[idx].name;
    var stars = $('resStars').children;
    for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
    $('resTouch').textContent = r.touches;
    $('resTime').textContent = r.time.toFixed(1);
    $('resBolts').textContent = r.bolts + '/3';
    $('resGold').textContent = r.par.toFixed(1);
    $('resCrown').classList.toggle('won', r.crown);
    var n = r.news, news = [];
    if (n.crown) news.push('👑 تاج السرعة!');
    else if (n.newBest) news.push('⏱ أسرع من قبل!');
    if (n.skin) news.push('✨ لون جديد للشرارة!');
    if (n.rush) news.push('⚡ فُتح سباق السلك!');
    else if (n.opened > 0 && n.opened === idx + 1) news.push('🔓 فُتحت المرحلة التالية');
    $('resNews').textContent = news.join(' · ');
    $('resNews').hidden = !news.length;
    $('resNext').hidden = idx >= SH.LEVELS.length - 1;
    setScreen('result');
    if (J) for (var k = 0; k < r.stars; k++) J.star(k);
  }
  function settleRush() {
    if (!roundOpen) return;
    roundOpen = false;
    var sc = SH.rushScore(rw);
    Kit.stats.end('end', sc);
    ddaRush.result(Kit.clamp(rw.metres / 160, 0, 1));
    rushEnd = { score: sc, metres: rw.metres, bolts: rw.bolts, best: SH.recordRush(save, sc) };
    fresh = false;
    persist();
    overT = 1.1;
  }
  function showOver() {
    var r = rushEnd;
    $('overTitle').textContent = r.best ? 'رقم جديد! 🏆' : 'انقطع السلك! ⚡';
    $('overScore').textContent = r.score;
    $('overMetres').textContent = r.metres;
    $('overBolts').textContent = r.bolts;
    $('overBest').textContent = save.rush;
    setScreen('over');
    if (J) { if (r.best) J.levelUp(); else J.chime(0); }
  }
  function pause() {
    if (screen !== 'play') return;
    if (world) SH.drop(world, 'pause');
    input.inside = false;
    setScreen('pause');
  }
  function resume() { if (screen === 'pause') setScreen('play'); }
  function home() { closeRound(); setScreen(mode === 'rush' ? 'title' : 'map'); }
  Kit.lifecycle({ pause: pause, reset: function () { input.inside = false; if (world) SH.drop(world, 'focus'); } });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ input */
  function point(e) {
    var p = view.toLogical(e.clientX, e.clientY);
    input.x = p.x; input.y = p.y;
    touchy = e.pointerType === 'touch';
  }
  canvas.addEventListener('pointermove', function (e) { point(e); input.inside = e.pointerType !== 'touch' || e.buttons > 0 || e.pressure > 0; });
  canvas.addEventListener('pointerdown', function (e) { point(e); input.inside = true; });
  canvas.addEventListener('pointerup', function (e) { if (e.pointerType === 'touch') { input.inside = false; if (world) SH.drop(world, 'up'); } });
  canvas.addEventListener('pointercancel', function () { input.inside = false; });
  canvas.addEventListener('pointerleave', function () { input.inside = false; });
  window.addEventListener('blur', function () { input.inside = false; });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var c = e.code, enter = c === 'Enter' || c === 'NumpadEnter';
    if (c === 'Escape' || c === 'KeyP') {
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (screen === 'map' || screen === 'skins') setScreen('title');
      else if (screen === 'result' && c === 'Escape') setScreen('map');
      else if (screen === 'over' && c === 'Escape') setScreen('title');
      return;
    }
    if (screen === 'title' && (enter || c === 'Space')) { e.preventDefault(); start(nextLevel()); }
    else if (screen === 'pause' && (enter || c === 'Space')) { e.preventDefault(); resume(); }
    else if ((screen === 'pause' || screen === 'play') && c === 'KeyR') again();
    else if (screen === 'result' && cardT > 0.6) {
      if (c === 'KeyR') start(idx);
      else if (enter && !$('resNext').hidden) { e.preventDefault(); start(idx + 1); }
    } else if (screen === 'over' && cardT > 0.6 && (c === 'KeyR' || enter || c === 'Space')) { e.preventDefault(); startRush(); }
  });
  function keyDir() {
    var K = Kit.keys;
    input.kx = (K.anyDown(['ArrowRight', 'KeyD']) ? 1 : 0) - (K.anyDown(['ArrowLeft', 'KeyA']) ? 1 : 0);
    input.ky = (K.anyDown(['ArrowDown', 'KeyS']) ? 1 : 0) - (K.anyDown(['ArrowUp', 'KeyW']) ? 1 : 0);
  }

  $('btnPlay').addEventListener('click', function () { start(nextLevel()); });
  $('btnRush').addEventListener('click', startRush);
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setScreen('map'); });
  $('btnSkins').addEventListener('click', function () { if (J) J.tap(); setScreen('skins'); });
  $('mapBack').addEventListener('click', function () { setScreen('title'); });
  $('skinsBack').addEventListener('click', function () { setScreen('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', again);
  $('btnHome').addEventListener('click', home);
  $('resAgain').addEventListener('click', function () { start(idx); });
  $('resNext').addEventListener('click', function () { start(idx + 1); });
  $('resMap').addEventListener('click', function () { setScreen('map'); });
  $('overAgain').addEventListener('click', startRush);
  $('overHome').addEventListener('click', function () { setScreen('title'); });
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
  function zapFx(e) {
    Kit.track.miss();
    if (!Kit.motion.reduced()) shake.add(9);
    flash = 0.28; hudBump = 0.4;
    if (J) J.error();
    fx.burst(e.x, e.y, { count: Kit.motion.reduced() ? 8 : 22, colors: ['#fff', '#ffe14d', '#ff4d9a'], speed: 320, gravity: 200, life: 0.5 });
    popup(e.x, e.y - 30, OUCH[(e.touches || 1) % OUCH.length], '#ff6b9d', 34);
  }
  function handleEvents(list) {
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.type === 'grab') { if (J) J.tap(); if (coach === 1) coach = 2; }
      else if (e.type === 'drop' || e.type === 'ready') dropT = world ? world.t : 0;
      else if (e.type === 'zap') zapFx(e);
      else if (e.type === 'empty') { popup(world.x, world.y - 70, 'البطارية فارغة! 🔋', '#ffb02e', 28); if (J) J.whoosh(0.4); }
      else if (e.type === 'back') { dropT = world.t; }
      else if (e.type === 'lantern') {
        Kit.track.hit();
        if (J) J.chime(1);
        fx.burst(e.x, e.y, { count: 12, colors: ['#ffe680', '#fff'], speed: 160, gravity: 0, life: 0.5 });
        if (e.recharge) popup(e.x, e.y - 40, '🔋 شُحنت!', '#5dffb0', 26);
        if (coach === 2) endCoach();
      } else if (e.type === 'bolt') {
        Kit.track.hit();
        if (J) J.coin(e.got);
        fx.burst(e.x, e.y, { count: 14, colors: ['#ffe14d', '#fff'], speed: 200, gravity: 0, life: 0.6 });
        popup(e.x, e.y - 24, '+⚡', '#ffe14d', 28);
      } else if (e.type === 'win') {
        celebrate = 1.6;
        if (J) J.levelUp();
        var L = world.L;
        fx.burst(L.end.x, L.end.y - 20, { count: Kit.motion.reduced() ? 20 : 60, colors: ['#ffe14d', '#3df0ff', '#ff6b9d', '#5dffb0', '#fff'], speed: 420, gravity: 300, life: 1.2 });
        popup(L.end.x + 40, L.end.y - 80, e.touches === 0 ? 'بلا لمس! 🌟' : 'استيقظ المصباح! 💡', '#fff27a', 36);
        settle();
      } else if (e.type === 'go') { if (J) J.whoosh(0.5); }
      else if (e.type === 'mark') { if (J) J.streak(Math.min(8, e.metres / 50)); popup(rw.x, rw.y - 60, LTR(e.metres) + ' م!', '#59d8ff', 34); }
      else if (e.type === 'over') { if (J) J.fail(); fx.burst(rw.x, rw.y, { count: 40, colors: ['#fff', '#59d8ff', '#ff6b9d'], speed: 380, gravity: 250, life: 0.9 }); settleRush(); }
    }
    list.length = 0;
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    cardT += dt; // game time on a card: a held key cannot skip it, however slow the PC
    if (screen === 'title' || screen === 'map' || screen === 'skins') { stepDemo(dt); return; }
    if (screen !== 'play') return;
    keyDir();
    var sx, sy;
    if (mode === 'rush' && rw) {
      if (!rw.over) { SH.rushStep(rw, dt, input); Kit.stats.busy(); }
      else { rw.t += dt; overT -= dt; if (overT <= 0 && rushEnd) showOver(); }
      handleEvents(rw.ev);
      sx = rw.x; sy = rw.y;
      crackleSound(rw.danger, dt);
    } else if (world) {
      if (!world.done) {
        SH.step(world, dt, input);
        if (world.state === 'bounce' || world.state === 'home' || coach) Kit.stats.busy();
        if (world.started && ++recN % 6 === 0) rec.push([Math.round(world.x), Math.round(world.y)]);
      } else {
        world.t += dt;
        celebrate -= dt;
        Kit.stats.busy();
        if (celebrate <= 0 && settled && screen === 'play') showResult();
      }
      handleEvents(world.ev);
      sx = world.x; sy = world.y;
      crackleSound(world.state === 'held' ? world.danger : 0, dt);
      var cur = world.state === 'held' ? 'none' : 'crosshair';
      if (canvas.style.cursor !== cur) canvas.style.cursor = cur;
    }
    if (sx !== undefined) {
      var mx = sx - lastX, my = sy - lastY, ml = Math.hypot(mx, my);
      if (ml > 0.5) { look[0] += (mx / ml - look[0]) * 0.3; look[1] += (my / ml - look[1]) * 0.3; }
      if (ml > 1 && !Kit.motion.reduced()) { trail.push({ x: sx, y: sy, life: 0.35 }); if (trail.length > 24) trail.shift(); }
      lastX = sx; lastY = sy;
    }
    for (var i = trail.length - 1; i >= 0; i--) { trail[i].life -= dt; if (trail[i].life <= 0) trail.splice(i, 1); }
    for (var p = popups.length - 1; p >= 0; p--) { popups[p].life -= dt; popups[p].y -= 30 * dt; if (popups[p].life <= 0) popups.splice(p, 1); }
    fx.update(dt);
    shake.update(dt);
    if (flash > 0) flash -= dt;
    if (hudBump > 0) hudBump -= dt;
    Kit.keys.endFrame();
  }
  // A soft crackle while the spark is close to a wall.
  function crackleSound(d, dt) {
    crackle -= dt;
    if (d > 0.6 && crackle <= 0) { crackle = 0.32 - d * 0.12; if (J) J.hover(); }
  }

  // The title shows the first wire with a spark that walks itself to the lamp.
  function stepDemo(dt) {
    if (!demo || demo.w.done && demo.w.t > demo.end + 1.4) {
      demo = { w: SH.create(SH.build(SH.LEVELS[0], SH.params(0.3))), s: 0, end: 0 };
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

  /* ------------------------------------------------------------ drawing */
  function picture(L, wd, seed) {
    if (pic && picFor === L) return pic;
    var k = Kit.clamp(view.scale * view.dpr, 0.5, 2);
    pic = document.createElement('canvas');
    pic.width = Math.round(W * k); pic.height = Math.round(H * k);
    var c = pic.getContext('2d');
    c.scale(k, k);
    A.bake(c, L, wd, seed);
    picFor = L;
    return pic;
  }
  function render() {
    var c = ctx;
    if (screen === 'title' || screen === 'map' || screen === 'skins') {
      if (!demo) stepDemo(0);
      drawWire(c, demo.w, SH.WORLDS[0], 1, false);
      return;
    }
    c.save();
    c.translate(shake.x, shake.y);
    if (mode === 'rush' && rw) drawRush(c);
    else if (world) drawWire(c, world, worldOf(idx), idx + 1, true);
    c.restore();
    if (flash > 0) { c.fillStyle = 'rgba(255,77,154,' + flash * 0.4 + ')'; c.fillRect(0, 0, W, H); }
    if (mode === 'rush' && rw) rushHud(c);
    else if (world) hud(c);
  }
  function mood(w) {
    if (w.done) return 'happy';
    if (w.state === 'bounce' || w.state === 'home') return 'stun';
    if (w.state === 'held' && w.danger > 0.6) return 'scared';
    return w.state === 'held' ? 'held' : 'wait';
  }
  function drawTrail(c) {
    var col = skinColor();
    for (var i = 0; i < trail.length; i++) {
      var tr = trail[i];
      c.globalAlpha = tr.life / 0.35 * 0.5;
      c.fillStyle = col === 'rainbow' ? 'hsl(' + (i * 15) + ',100%,65%)' : col;
      c.beginPath(); c.arc(tr.x, tr.y, 3 + i * 0.25, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  }
  function drawWire(c, w, wd, seed, live) {
    c.drawImage(picture(w.L, wd, seed), 0, 0, W, H);
    var g = live && ghosts[idx] && w.started && !w.done ? ghosts[idx][Math.min(ghosts[idx].length - 1, Math.floor(w.clock * 10))] : null;
    A.wire(c, w, { world: wd, ghost: g ? { x: g[0], y: g[1] } : null });
    if (live) drawTrail(c);
    var waiting = live && w.state === 'wait' && !w.done && (!w.started || w.t - dropT < 6);
    A.spark(c, w.x, w.y, w.t, { color: live ? skinColor() : '#ffe14d', mood: mood(w), look: live ? look : [-1, 0], ring: waiting });
    if (!live) return;
    fx.draw(c);
    if (coach) drawCoach(c, w);
    else if (w.state === 'wait' && !w.done && w.started && w.t - dropT < 4) bubble(c, w.x, w.y - 48, touchy ? 'المس الشرارة 👆' : 'خذ الشرارة 👆', '#fff');
    drawPopups(c);
  }
  function drawRush(c) {
    A.rush(c, rw, SH.rushView(rw));
    drawTrail(c);
    var shield = rw.grace > 0 && Math.floor(rw.t * 12) % 2 === 0;
    if (!rw.over && !shield) A.spark(c, rw.x, rw.y, rw.t, { color: skinColor(), mood: rw.grace > 0.9 ? 'stun' : rw.danger > 0.6 ? 'scared' : rw.mode === 'run' ? 'held' : 'wait', look: [-1, 0], ring: rw.mode === 'ready' });
    fx.draw(c);
    if (rw.mode === 'ready') bubble(c, rw.x, rw.y - 60, touchy ? 'المس الشرارة لتنطلق!' : 'ضع الفأرة على الشرارة لتنطلق!', '#ffe14d');
    drawPopups(c);
  }

  function bubble(c, x, y, text, bg) {
    c.save();
    c.direction = 'rtl';
    c.font = '700 24px Fredoka, sans-serif';
    c.textAlign = 'center';
    var tw = c.measureText(text).width + 30;
    x = Kit.clamp(x, tw / 2 + 8, W - tw / 2 - 8);
    y = Kit.clamp(y, 112, H - 30);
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
      var k = (t % 2) / 2, e = Math.min(1, k * 1.6), hx = w.x - 140 * (1 - e), hy = w.y + 90 * (1 - e);
      c.save();
      c.font = '48px sans-serif'; c.textAlign = 'center';
      c.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
      c.fillText('👆', hx + 10, hy + 40);
      c.restore();
      bubble(c, w.x - 60, w.y - 64, touchy ? 'ضع إصبعك على الشرارة' : 'ضع الفأرة على الشرارة', '#ffe14d');
    } else {
      var p = SH.at(w.L, Math.min(w.L.len, w.s + 150));
      bubble(c, p.x, p.y - 70, 'امشِ معها إلى المصباح 💡 ولا تلمس الحافة', '#5dffb0');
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
  function battery(c, x, y, cells, full) {
    var bump = hudBump > 0 ? Math.sin(hudBump * 40) * 4 : 0;
    c.save();
    c.translate(x + bump, y);
    var wd = full * 22 + 10;
    c.fillStyle = '#141a44'; c.strokeStyle = '#fff'; c.lineWidth = 3;
    c.beginPath(); c.roundRect(-wd / 2, -16, wd, 32, 8); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.fillRect(-wd / 2 - 6, -6, 5, 12);
    var col = cells <= 1 ? '#ff5e5e' : cells === 2 ? '#ffb02e' : '#5dffb0';
    for (var k = 0; k < full; k++) {
      c.fillStyle = k >= full - cells ? col : '#2a3270';
      c.beginPath(); c.roundRect(-wd / 2 + 6 + k * 22, -10, 18, 20, 4); c.fill();
    }
    c.restore();
  }
  function hud(c) {
    var w = world, L = w.L;
    c.save();
    c.fillStyle = 'rgba(8,10,40,0.6)';
    c.fillRect(0, 0, W, 78);
    c.direction = 'rtl';
    c.textAlign = 'right';
    c.font = '700 28px Fredoka, sans-serif';
    c.fillStyle = worldOf(idx).color;
    c.fillText(LTR(levelId(idx)) + ' · ' + SH.LEVELS[idx].name, W - 84, 50);
    battery(c, 820, 40, w.cells, L.cells);
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.font = '700 28px Fredoka, sans-serif';
    c.fillText('⏱ ' + LTR(w.clock.toFixed(1)), 640, 38);
    c.font = '700 17px Fredoka, sans-serif';
    c.fillStyle = w.clock <= L.par ? '#ffe14d' : '#8a93c8';
    c.fillText('👑 ' + LTR(L.par.toFixed(1)) + (save.best[idx] ? '  ·  الأفضل ' + LTR(save.best[idx].toFixed(1)) : ''), 640, 64);
    c.font = '700 26px Fredoka, sans-serif';
    c.fillStyle = '#ffe14d';
    c.fillText('⚡ ' + LTR(w.bolts.filter(Boolean).length + '/' + L.bolts.length), 470, 50);
    // progress to the lamp, from right to left
    var x0 = 340, x1 = 120, pr = Math.min(1, w.best / L.len);
    c.fillStyle = '#ffffff22'; c.beginPath(); c.roundRect(x1, 31, x0 - x1, 18, 9); c.fill();
    c.fillStyle = worldOf(idx).color; c.beginPath(); c.roundRect(x0 - Math.max(18, (x0 - x1) * pr), 31, Math.max(18, (x0 - x1) * pr), 18, 9); c.fill();
    c.font = '22px sans-serif'; c.fillText('💡', x1 - 14, 48);
    c.restore();
  }
  function rushHud(c) {
    var r = rw;
    c.save();
    c.fillStyle = 'rgba(8,10,40,0.6)';
    c.fillRect(0, 0, W, 78);
    c.direction = 'rtl';
    c.textAlign = 'right';
    c.font = '700 28px Fredoka, sans-serif';
    c.fillStyle = A.RUSH.color;
    c.fillText('سباق السلك', W - 84, 50);
    battery(c, 840, 40, Math.max(0, r.cells), 3);
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.font = '700 34px Fredoka, sans-serif';
    c.fillText(LTR(r.metres) + ' م', 640, 44);
    c.font = '700 17px Fredoka, sans-serif';
    c.fillStyle = '#8a93c8';
    c.fillText('الأفضل ' + LTR(save.rush) + ' · النقاط ' + LTR(SH.rushScore(r)), 640, 68);
    c.font = '700 26px Fredoka, sans-serif';
    c.fillStyle = '#ffe14d';
    c.fillText('⚡ ' + LTR(r.bolts), 470, 50);
    c.fillStyle = '#5dffb0';
    c.fillText('🚀 ' + LTR(Math.round(r.v / 10)), 300, 50);
    c.restore();
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  window.__game = {
    get state() {
      var w = world, r = rw;
      return {
        screen: screen, mode: mode, level: idx, id: mode === 'rush' ? 'rush' : w ? levelId(idx) : '',
        held: !!(w && w.state === 'held'), wait: !!(w && w.state === 'wait'), wstate: w ? w.state : '',
        spark: w ? { x: r1(w.x), y: r1(w.y) } : r ? { x: r1(r.x), y: r1(r.y) } : null,
        touches: w ? w.touches : r ? r.touches : 0, cells: w ? w.cells : r ? r.cells : 0, cp: w ? w.cp : 0, best: w ? r1(w.best) : 0,
        dragged: w ? r1(w.dragged) : r ? r1(r.dragged) : 0, time: w ? Math.round(w.t * 1000) / 1000 : r ? Math.round(r.t * 1000) / 1000 : 0,
        clock: w ? r1(w.clock) : r ? r1(r.clock) : 0, done: !!(w && w.done), bolts: w ? w.bolts.filter(Boolean).length : r ? r.bolts : 0,
        coach: coach, stars: settled ? settled.stars : 0, crown: !!(settled && settled.crown), par: w ? w.L.par : 0,
        width: w ? w.L.hw : 0, tier: mode === 'rush' ? ddaRush.tier : dda.tier, fx: fx.list.length, danger: w ? r1(w.danger) : r ? r1(r.danger) : 0,
        rush: r ? { mode: r.mode, metres: r.metres, score: SH.rushScore(r), over: r.over, v: Math.round(r.v), cam: Math.round(r.cam) } : null,
        atStart: !!(w && !w.touches && !w.dragged && Math.hypot(w.x - w.L.start.x, w.y - w.L.start.y) < 0.5)
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    world: function () { return world; },
    rushWorld: function () { return rw; },
    point: function (x, y) { var b = canvas.getBoundingClientRect(); return { x: b.left + x * view.scale, y: b.top + y * view.scale }; },
    at: function (s) { var p = SH.at(world.L, s); return { x: p.x, y: p.y, hw: world.L.hw }; },
    start: start,
    rush: startRush
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();

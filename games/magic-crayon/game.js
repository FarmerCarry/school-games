/* القلم السحري — screens, drawing with the pointer, the camera shake and pops, hints, the
 * level map, the trucks and saves, around the rules (engine.js) and the drawing (art.js).
 * One level played is one Kit.stats round: it ends 'win' at the flag (with its stars) or
 * 'quit' when the child leaves it or starts it over. Each crash is a Kit.track miss. */
(function () {
  'use strict';
  var Kit = window.Kit, MC = window.MagicCrayon, A = MC.art, J = Kit.juice, M = Math, U = A.U;
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game');
  var view = Kit.fit(canvas, A.W, A.H, { maxDpr: 1.5 });
  var g = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 5 });
  Kit.muteButton();
  var L = MC.LEVELS;

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('magic-crayon');
  var save = MC.loadSave(store.get('save', null));
  var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() { if (store.set('save', save) === false) { saveUI.failed(); return false; } saveUI.saved(); return true; }
  var dda = Kit.dda('magic-crayon', { id: 'main', target: 0.72, tiers: 5 });

  /* ------------------------------------------------------------ state */
  var screen = 'title', back = 'title';
  var G = { li: 0, w: null, page: null, budget: 99, crayon: 0, draw: null, open: false, crashes: 0, hint: false,
    spin: 0, squash: 0, t: 0, resetT: 0, winT: 0, tip: '', tipT: 0, tab: 0, frames: 0, tries: 0 };
  var demo = { w: null, page: null, t: 0, spin: 0, wait: 0 };
  var SCREENS = { title: 'scrTitle', pause: 'scrPause', win: 'scrWin', levels: 'scrLevels', trucks: 'scrTrucks' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('hud').hidden = !(s === 'play' || s === 'pause' || s === 'win');
    document.body.dataset.screen = s;
    if (s === 'title') paintTitle();
    if (s === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function say(t) { $('live').textContent = t; }
  function truckModel() { return MC.TRUCKS[save.truck] || MC.TRUCKS[0]; }
  function newTrucks() { return MC.TRUCKS.filter(function (t, i) { return MC.truckOpen(save, i); }).length; }
  function paintTitle() {
    var n = MC.next(save);
    $('tStars').textContent = MC.total(save);
    $('tNext').textContent = 'المرحلة ' + L[n].id.slice(1);
    $('tTrucks').textContent = newTrucks() + '/' + MC.TRUCKS.length;
    $('truckDot').hidden = !(newTrucks() > save.seenTrucks);
  }

  /* ------------------------------------------------------------ a level */
  function openLevel(i) {
    closeRound();
    G.li = i; var lv = L[i];
    G.w = MC.create(lv);
    G.page = A.page(lv);
    G.budget = MC.inkFor(lv, dda.tier - 1);
    G.crayon = M.min(save.crayon, lv.crayons - 1);
    G.draw = null; G.crashes = 0; G.hint = false; G.resetT = 0; G.winT = 0; G.tries = 0;
    G.open = true;
    fx.clear();
    if (i === 0 && save.coach) Kit.stats.tutorial('start');
    Kit.stats.round(lv.id);
    Kit.track.tier(dda.tier);
    Kit.keys.reset();
    paintHud();
    setScreen('play');
    tip(lv.tip || '', 6);
    say('المرحلة ' + lv.id.slice(1) + ': ' + lv.name);
  }
  function closeRound() { if (G.open) { G.open = false; Kit.stats.end('quit'); } }
  function restartLevel() { J.back(); openLevel(G.li); }
  function paintHud() {
    var lv = L[G.li], w = G.w;
    $('hLevel').textContent = lv.id.slice(1);
    $('hName').textContent = lv.name;
    var st = $('hStars').children;
    for (var i = 0; i < 3; i++) st[i].className = w && i < w.got ? 'on' : '';
    var crs = $('crayons').children;
    for (var k = 0; k < 3; k++) { crs[k].hidden = k >= lv.crayons; crs[k].setAttribute('aria-checked', String(k === G.crayon)); }
    $('crayons').hidden = lv.crayons < 2;
    paintInk();
    var going = w && w.go;
    $('btnGo').textContent = going ? '■ قف' : '▶ انطلق!';
    $('btnGo').classList.toggle('stop', !!going);
    $('btnGo').classList.toggle('wiggle', !going && w && w.strokes.length > 0 && G.tries === 0);
    $('btnUndo').disabled = !(w && w.strokes.length);
    $('btnClear').disabled = !(w && w.strokes.length);
    $('btnHint').hidden = G.crashes < 2 && !G.hint;
    $('btnHint').classList.toggle('glow', !G.hint && G.crashes >= 2);
  }
  function paintInk() {
    var left = M.max(0, 1 - G.w.ink / G.budget);
    $('inkFill').style.width = (left * 100).toFixed(1) + '%';
    $('inkFill').parentNode.parentNode.classList.toggle('low', left < 0.2);
  }
  function tip(text, secs) {
    G.tip = text; G.tipT = text ? secs || 4 : 0;
    $('tip').hidden = !text; $('tip').textContent = text;
  }
  function banner(text, small) {
    var b = $('banner');
    b.innerHTML = text + (small ? '<small>' + small + '</small>' : '');
    b.hidden = false; G.bannerT = 1.2;
    b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  }
  function pickCrayon(k) {
    if (k >= L[G.li].crayons || k === G.crayon) return;
    G.crayon = k; save.crayon = k;
    J.select();
    paintHud();
    say('قلم ' + MC.CRAYONS[k].name + ': ' + MC.CRAYONS[k].tip);
  }
  function go() {
    var w = G.w;
    if (screen !== 'play' || G.winT) return;
    if (w.go) { stopTruck(); return; }
    if (w.crash) return;
    if (MC.go(w)) {
      G.tries++;
      J.whoosh(0.9);
      tip('');
      paintHud();
      say('انطلقت الشاحنة!');
    }
  }
  // Space while driving: the truck goes back to the start at once, the drawing stays.
  function stopTruck() {
    MC.reset(G.w); G.resetT = 0;
    J.back();
    paintHud();
  }
  function undo() {
    if (!G.w.strokes.length || screen !== 'play') return;
    MC.undo(G.w); J.back(); paintHud();
  }
  function clearDrawing() {
    if (!G.w.strokes.length) return;
    MC.clear(G.w); MC.reset(G.w); J.back(); paintHud();
  }
  function showHint() {
    if (G.hint) return;
    G.hint = true; J.chime(1);
    tip('💡 ارسم فوق الخطوط المنقّطة!', 5);
    paintHud();
  }

  /* ------------------------------------------------------------ events of a run */
  var WHY = { spike: 'أوه! الأشواك 🌵', fall: 'سقطت الشاحنة! 💨', flip: 'انقلبت الشاحنة! 🙃', stuck: 'علقت الشاحنة! 🧱' };
  function handle(w) {
    for (var i = 0; i < w.ev.length; i++) {
      var e = w.ev[i], tr = w.truck;
      if (e.type === 'star') {
        J.coin(); Kit.track.hit();
        fx.burst(e.x * U, e.y * U, { count: 18, colors: ['#ffd23f', '#fff3a8', '#ff9f1a'], speed: 260, life: 0.7, gravity: 300 });
        pop('⭐', e.x, e.y);
        paintHud();
      } else if (e.type === 'turbo') {
        J.whoosh(1.2); shake.add(4);
        fx.burst(tr.x * U - 30, tr.y * U + 10, { count: 10, colors: ['#ff7a1a', '#ffd08a'], speed: 180, life: 0.4, gravity: -60 });
      } else if (e.type === 'bounce') {
        J.jump(1); G.squash = 1;
        fx.burst(tr.x * U, tr.y * U + 20, { count: 10, colors: ['#21c063', '#a6f0c2'], speed: 200, life: 0.45 });
      } else if (e.type === 'land') {
        J.land(M.min(1, e.air)); G.squash = M.min(1, e.air); shake.add(M.min(8, e.air * 6));
        fx.burst(tr.x * U, tr.y * U + 24, { count: 8, color: '#c9b79a', speed: 120, life: 0.4, gravity: 200 });
      } else if (e.type === 'crash') {
        G.crashes++;
        Kit.track.miss(); dda.result(0);
        J.impact(0.8); shake.add(10);
        fx.burst(tr.x * U, tr.y * U, { count: 26, colors: ['#ff3b4e', '#ffd23f', '#555'], speed: 320, life: 0.8 });
        banner(WHY[e.why] || 'أوه!', 'سنحاول مرة أخرى…');
        G.resetT = 1.1;
        if (G.crashes === 2 && !G.hint) tip('💡 هل تريد تلميحًا؟ اضغط زر التلميح أو H', 5);
        paintHud();
        say(WHY[e.why] || 'اصطدمت');
      } else if (e.type === 'win') win(e.stars);
    }
    w.ev.length = 0;
  }
  function pop(text, x, y) {
    var el = document.createElement('div');
    el.className = 'mc-pop'; el.textContent = text;
    var r = canvas.getBoundingClientRect();
    el.style.cssText = 'position:fixed;z-index:3;pointer-events:none;font-size:34px;left:' + (r.left + x * U * view.scale) + 'px;top:' + (r.top + y * U * view.scale) + 'px;transform:translate(-50%,-50%);transition:transform .7s ease-out,opacity .7s;';
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.style.transform = 'translate(-50%,-180%) scale(1.4)'; el.style.opacity = '0'; });
    setTimeout(function () { el.remove(); }, 750);
  }
  function win(stars) {
    var lv = L[G.li], before = save.stars[G.li], trucksBefore = newTrucks();
    G.open = false;
    Kit.stats.end('win', stars);
    Kit.track.hit(); dda.result(1);
    if (G.li === 0 && save.coach) { save.coach = false; Kit.stats.tutorial('done'); }
    save.stars[G.li] = M.max(before, stars);
    save.wins++;
    persist();
    J.levelUp();
    fx.burst(lv.flag[0] * U, (lv.flag[1] - 2) * U, { count: 40, colors: ['#ff3b4e', '#ffd23f', '#2f80ed', '#21c063', '#ff5ca8'], speed: 380, life: 1.1, gravity: 260 });
    G.winT = 0.9;
    // the card follows a beat later
    var wst = $('wStars').children;
    for (var i = 0; i < 3; i++) wst[i].className = i < stars ? 'on' : '';
    $('wTitle').textContent = stars === 3 ? 'ممتاز!' : stars ? 'رائع!' : 'وصلت!';
    var line = stars === 3 ? 'جمعت كل النجوم!' : 'اجمع النجوم الثلاث في رحلة واحدة!';
    if (before === 3 && stars < 3) line = 'نجومك الثلاث محفوظة.';
    $('wLine').textContent = line;
    var news = [], after = newTrucks();
    if (after > trucksBefore) news.push('🚚 شاحنة جديدة: «' + MC.TRUCKS[after - 1].name + '»!');
    var nx = G.li + 1;
    if (nx < L.length && nx % 8 === 0 && !before) news.push('🌍 عالم جديد: ' + MC.WORLDS[nx / 8].name + '!');
    $('wNews').hidden = !news.length; $('wNews').textContent = news.join(' ');
    $('btnNext').hidden = G.li >= L.length - 1 || !MC.isOpen(save, G.li + 1);
    say('وصلت إلى العلم! النجوم: ' + stars);
  }
  function next() {
    if (G.li + 1 < L.length && MC.isOpen(save, G.li + 1)) { J.select(); openLevel(G.li + 1); }
    else { J.select(); showLevels(); }
  }

  /* ------------------------------------------------------------ drawing with the pointer */
  function toWorld(e) { var p = view.toLogical(e.clientX, e.clientY); return { x: p.x / U, y: p.y / U }; }
  var lastScribble = 0;
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || G.winT) return;
    if (e.button === 2) { undo(); return; }
    if (e.button !== 0) return;
    var p = toWorld(e);
    if (G.w.ink >= G.budget - 0.3) { J.error(); banner('نفد الحبر! 🖍️', 'تراجع أو امسح لترسم من جديد'); return; }
    if (!MC.canDraw(G.w, p.x, p.y)) { J.error(); return; }
    G.draw = [p.x, p.y]; G.drawLen = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!G.draw) return;
    var p = toWorld(e), n = G.draw.length, d = M.hypot(p.x - G.draw[n - 2], p.y - G.draw[n - 1]);
    if (d < 0.12) return;
    if (G.w.ink + G.drawLen + d > G.budget) return;
    G.draw.push(p.x, p.y); G.drawLen += d;
    var now = performance.now();
    if (now - lastScribble > 70) { lastScribble = now; Kit.audio.noise({ dur: 0.05, vol: 0.05, filter: 1800 + M.random() * 900 }); }
  });
  function endDraw() {
    if (!G.draw) return;
    var pts = G.draw; G.draw = null;
    if (pts.length < 4) { tip('اسحب لترسم خطًّا! 🖍️', 3); return; }
    var added = MC.addStroke(G.w, G.crayon, pts, G.budget);
    if (added.length) {
      J.pop(0.9);
      if (G.li === 0 && !G.w.go && G.tries === 0) tip('ممتاز! الآن اضغط ▶ انطلق! أو المسافة', 5);
    } else J.error();
    paintHud();
  }
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ------------------------------------------------------------ keys */
  window.addEventListener('keydown', function (e) {
    var c = e.code;
    if (!Kit.isGameKeyEvent(e) && c !== 'KeyZ' && c !== 'KeyH') return;
    if (screen === 'title') {
      if ((c === 'Enter' || c === 'Space') && !e.repeat) { e.preventDefault(); playNext(); }
    } else if (screen === 'play') {
      if (c === 'Space' || c === 'Enter') { e.preventDefault(); if (!e.repeat) go(); }
      else if (c === 'Digit1' || c === 'Numpad1') pickCrayon(0);
      else if (c === 'Digit2' || c === 'Numpad2') pickCrayon(1);
      else if (c === 'Digit3' || c === 'Numpad3') pickCrayon(2);
      else if (c === 'KeyZ' && !e.repeat) undo();
      else if (c === 'KeyR' && !e.repeat) restartLevel();
      else if (c === 'KeyH' && !e.repeat && G.crashes >= 2) showHint();
      else if ((c === 'KeyP' || c === 'Escape') && !e.repeat) pause();
    } else if (screen === 'pause') {
      if ((c === 'KeyP' || c === 'Escape') && !e.repeat) { e.preventDefault(); resume(); }
    } else if (screen === 'win' && G.winT <= 0 && !e.repeat) {
      if (c === 'Enter' || c === 'Space') { e.preventDefault(); next(); }
      else if (c === 'KeyR') restartLevel();
    } else if ((screen === 'levels' || screen === 'trucks') && c === 'Escape') { e.preventDefault(); goBack(); }
  });

  /* ------------------------------------------------------------ menus */
  function playNext() { J.select(); openLevel(MC.next(save)); }
  function pause() { if (screen !== 'play') return; G.draw = null; $('pLevel').textContent = L[G.li].id.slice(1) + ' · ' + L[G.li].name; setScreen('pause'); say('استراحة'); }
  function resume() { if (screen === 'pause') { J.select(); setScreen('play'); } }
  function toMenu() { closeRound(); J.back(); setScreen('title'); }
  function goBack() { J.back(); if (back === 'pause') setScreen('pause'); else if (back === 'win') setScreen('win'); else setScreen('title'); }
  function showLevels() {
    back = screen === 'pause' || screen === 'win' ? screen : 'title';
    G.tab = G.w && screen !== 'title' ? L[G.li].world : M.floor(MC.next(save) / 8);
    paintLevels();
    setScreen('levels');
  }
  function paintLevels() {
    var tabs = $('lTabs'); tabs.innerHTML = '';
    MC.WORLDS.forEach(function (wd, i) {
      var b = document.createElement('button'), open = MC.isOpen(save, i * 8);
      b.type = 'button'; b.className = 'tab'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(i === G.tab));
      b.textContent = (open ? '' : '🔒 ') + wd.name;
      b.addEventListener('click', function () { G.tab = i; J.tap(); paintLevels(); });
      tabs.appendChild(b);
    });
    var grid = $('lGrid'); grid.innerHTML = '';
    var nx = MC.next(save);
    for (var j = 0; j < 8; j++) (function (i) {
      var lv = L[i], b = document.createElement('button'), open = MC.isOpen(save, i), n = save.stars[i];
      b.type = 'button'; b.className = 'lv' + (i === nx ? ' next' : ''); b.disabled = !open;
      b.innerHTML = '<b dir="ltr">' + (open ? lv.id.slice(1) : '🔒') + '</b><small>' + lv.name + '</small><span class="st">' + '★★★'.slice(0, n) + '<s>' + '★★★'.slice(n) + '</s></span>';
      b.setAttribute('aria-label', 'المرحلة ' + lv.id.slice(1) + ' ' + lv.name + (open ? '، النجوم ' + n : '، مقفلة'));
      b.addEventListener('click', function () { if (!open) { J.error(); return; } J.select(); openLevel(i); });
      grid.appendChild(b);
    })(G.tab * 8 + j);
    var need = MC.WORLD_NEED[G.tab];
    $('lNote').textContent = MC.isOpen(save, G.tab * 8) ? 'نجومك: ' + MC.total(save) + ' ⭐' : 'افتح هذا العالم بإنهاء العالم السابق أو بجمع ' + need + ' ⭐ (معك ' + MC.total(save) + ')';
  }
  function showTrucks() {
    back = 'title';
    save.seenTrucks = newTrucks(); persist();
    $('kStars').textContent = MC.total(save);
    var grid = $('kGrid'); grid.innerHTML = '';
    MC.TRUCKS.forEach(function (t, i) {
      var open = MC.truckOpen(save, i), b = document.createElement('button');
      b.type = 'button'; b.className = 'tk' + (i === save.truck ? ' on' : '') + (open ? '' : ' locked');
      var cv = document.createElement('canvas'); cv.width = 240; cv.height = 160;
      b.appendChild(cv);
      var name = document.createElement('span'); name.textContent = t.name; b.appendChild(name);
      var sm = document.createElement('small'); sm.textContent = open ? (i === save.truck ? 'مختارة ✓' : 'اختر') : '🔒 ' + t.need + ' ⭐'; b.appendChild(sm);
      A.preview(cv.getContext('2d'), t, 240, 160);
      b.addEventListener('click', function () {
        if (!open) { J.error(); return; }
        save.truck = i; persist(); J.select(); showTrucks();
      });
      grid.appendChild(b);
    });
    setScreen('trucks');
  }

  function on(id, fn) { $(id).addEventListener('click', fn); }
  on('btnPlay', playNext);
  on('btnLevels', function () { J.select(); showLevels(); });
  on('btnTrucks', function () { J.select(); showTrucks(); });
  on('btnPause', pause);
  on('btnResume', resume);
  on('btnRestart', restartLevel);
  on('btnPLevels', function () { J.select(); showLevels(); });
  on('btnMenu', toMenu);
  on('btnGo', function () { go(); try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } });
  on('btnUndo', undo);
  on('btnClear', clearDrawing);
  on('btnHint', showHint);
  on('btnNext', next);
  on('btnReplay', restartLevel);
  on('btnWLevels', function () { J.select(); showLevels(); });
  on('lBack', goBack);
  on('kBack', goBack);
  $('crayons').addEventListener('click', function (e) {
    var b = e.target.closest('.cr');
    if (b) { pickCrayon(+b.dataset.k); try { canvas.focus({ preventScroll: true }); } catch (err) { canvas.focus(); } }
  });

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    G.frames++;
    if (screen === 'title' || screen === 'levels' || screen === 'trucks') return updateDemo(dt);
    // a pause freezes everything; the win card keeps the flag and the confetti going
    if (screen !== 'play' && screen !== 'win') return;
    G.t += dt;
    shake.update(dt); fx.update(dt);
    if (G.bannerT > 0 && (G.bannerT -= dt) <= 0) $('banner').hidden = true;
    G.squash = M.max(0, G.squash - dt * 4);
    if (screen !== 'play') return;
    var w = G.w;
    if (G.tipT > 0 && (G.tipT -= dt) <= 0) tip('');
    MC.step(w, dt);
    handle(w);
    var tr = w.truck;
    G.spin += (tr.vx * M.cos(tr.a) + tr.vy * M.sin(tr.a)) * dt / 0.44;
    if (G.resetT > 0 && (G.resetT -= dt) <= 0) { MC.reset(w); paintHud(); }
    if (G.winT > 0 && (G.winT -= dt) <= 0) { G.winT = 0; setScreen('win'); }
    Kit.keys.endFrame();
  }
  function updateDemo(dt) {
    demo.t += dt;
    if (!demo.w) { demo.w = MC.create(L[0]); demo.page = A.page(L[0]); L[0].sol.forEach(function (s) { MC.addStroke(demo.w, s.k, s.p, null); }); demo.wait = 1; }
    var w = demo.w;
    if (demo.wait > 0) { if ((demo.wait -= dt) <= 0) MC.go(w); }
    MC.step(w, dt);
    w.ev.length = 0;
    demo.spin += w.truck.vx * dt / 0.44;
    if (w.done || w.crash) { demo.hold = (demo.hold || 0) + dt; if (demo.hold > 1.2) { demo.hold = 0; MC.reset(w); demo.wait = 0.8; } }
    Kit.keys.endFrame();
  }
  function render() {
    var playing = screen === 'play' || screen === 'pause' || screen === 'win';
    var w = playing ? G.w : demo.w, page = playing ? G.page : demo.page;
    if (!w) return;
    var lv = w.lv, t = playing ? G.t : demo.t;
    g.save();
    g.drawImage(page, 0, 0);
    if (shake.x || shake.y) g.translate(shake.x, shake.y);
    A.fans(g, lv, t);
    if (playing && G.hint) A.ghost(g, lv.sol, t);
    for (var i = 0; i < w.strokes.length; i++) A.stroke(g, w.strokes[i].k, w.strokes[i].p);
    if (playing && G.draw && G.draw.length >= 4) A.stroke(g, G.crayon, G.draw, 0.75);
    A.movers(g, w);
    A.stars(g, w, t);
    A.flag(g, lv, t, w.done);
    if (!w.crash || G.resetT > 0.6) A.truck(g, w.truck, playing ? truckModel() : MC.TRUCKS[0], playing ? G.spin : demo.spin, G.squash);
    // where the truck is about to go: a little arrow before the start
    if (playing && !w.go && !w.crash && !G.winT) {
      var tr = w.truck, bob = M.sin(t * 5) * 4;
      g.fillStyle = '#ff7a1a'; g.beginPath();
      g.moveTo(tr.x * U + 58 + bob, tr.y * U - 10); g.lineTo(tr.x * U + 78 + bob, tr.y * U); g.lineTo(tr.x * U + 58 + bob, tr.y * U + 10); g.closePath(); g.fill();
    }
    fx.draw(g);
    g.restore();
  }

  Kit.lifecycle({ pause: function () { if (screen === 'play') pause(); }, reset: function () { G.draw = null; } });
  window.addEventListener('pagehide', function () { persist(); });
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  setScreen('title');

  // Test hooks.
  window.__game = {
    get state() {
      var w = G.w, tr = w && w.truck;
      return { screen: screen, id: w ? w.lv.id : '', level: G.li, time: G.t, rolling: !!(w && w.go), strokes: w ? w.strokes.length : 0,
        inkUsed: w ? +w.ink.toFixed(2) : 0, budget: G.budget, crayon: G.crayon, got: w ? w.got : 0, crash: w ? w.crash : '', done: !!(w && w.done),
        crashes: G.crashes, hint: G.hint, truck: tr ? [+tr.x.toFixed(2), +tr.y.toFixed(2)] : null, total: MC.total(save), frames: G.frames };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    world: function () { return G.w; },
    open: function (i) { openLevel(i); },
    // draws a level's solving lines as if the child had drawn them
    solve: function () { L[G.li].sol.forEach(function (s) { MC.addStroke(G.w, s.k, s.p, null); }); paintHud(); },
    toScreen: function (x, y) { var r = canvas.getBoundingClientRect(); return { x: r.left + x * U * view.scale, y: r.top + y * U * view.scale }; },
    give: function (stars) { for (var i = 0; i < L.length && stars > 0; i++) { var n = M.min(3, stars); save.stars[i] = n; stars -= n; } persist(); paintTitle(); }
  };
  Kit.ready();
})();

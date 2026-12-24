/* ملك الانزلاق — screens, the one button, the camera, sounds, the garage, missions, the ghost
 * of the best run, saves and play statistics around the pure rules (engine.js) and the drawing
 * (art.js). Kit.dda sets the road's width, speed and edge forgiveness at every run start. */
(function () {
  'use strict';
  var Kit = window.Kit, DK = window.DK, A = DK.art, J = Kit.juice;
  var W = A.W, H = A.H;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = Kit.fmt;

  var canvas = $('game');
  var view = Kit.fit(canvas, W, H, { alpha: false, maxDpr: 1.5, onResize: function () { drawn = false; } });
  var ctx = view.ctx;
  var pointer = Kit.pointer(view);
  var fx = Kit.particles(), shake = Kit.shake({ decay: 3 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('drift-king');
  var saveUI = Kit.saveStatus({ retry: persist });
  var raw = store.get('save', null);
  if (!raw) { // the oldest saves kept each value under its own key
    var parts = {}, any = false;
    ['best', 'bestDist', 'coins', 'owned', 'car', 'runs', 'done', 'gems'].forEach(function (k) { var v = store.get(k, null); if (v != null) { parts[k] = v; any = true; } });
    if (any) raw = parts;
  }
  var save = DK.loadSave(raw);
  var ghost = store.get('ghost', null);
  if (!ghost || !Array.isArray(ghost.p)) ghost = null;
  function persist() {
    if (store.set('save', save) === false) { saveUI.failed(); return false; }
    saveUI.saved();
    return true;
  }
  var dda = Kit.dda('drift-king', { id: 'main', target: 0.7 });
  function carOf(id) { for (var i = 0; i < DK.CARS.length; i++) if (DK.CARS[i].id === id) return DK.CARS[i]; return DK.CARS[0]; }

  /* ------------------------------------------------------------ state */
  var G = { mode: 'title', w: null, demo: null, overT: 0, fallT: 0, roundOpen: false, rec: [], recT: 0, camZone: 0, zoneBlend: 0,
    coach: false, needFresh: false, testPilot: false };
  var drawn = false;

  function setMode(m) {
    G.mode = m;
    $('title').hidden = m !== 'title';
    $('garage').hidden = m !== 'garage';
    $('pause').hidden = m !== 'paused';
    $('over').hidden = m !== 'over';
    $('hud').hidden = !(m === 'play' || m === 'paused' || m === 'over');
    $('btnPause').hidden = m !== 'play';
    document.body.dataset.mode = m;
    drawn = false;
    if (m === 'title') paintTitle();
    if (m === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function say(t) { $('live').textContent = t; }

  /* ------------------------------------------------------------ missions */
  function missionText(m) {
    var n = '\u2066' + fmt(m.n) + '\u2069';
    switch (m.kind) {
      case 'score': return 'اجمع ' + n + ' نقطة في جولة';
      case 'coins': return 'اجمع ' + n + (m.n <= 10 ? ' عملات' : ' عملة') + ' في جولة';
      case 'combo': return n + ' انعطافات ممتازة متتالية';
      case 'jumps': return m.n === 1 ? 'اقفز من منحدر' : 'اقفز ' + n + ' مرات في جولة';
      case 'pads': return 'مُرّ على ' + n + ' أسهم سرعة في جولة';
      case 'turbos': return m.n === 1 ? 'أشعل التيربو 🔥' : 'أشعل التيربو ' + n + ' مرات في جولة';
      case 'gems': return 'التقط ' + n + ' جواهر في جولة';
      case 'zone': return 'صِل إلى ' + DK.zoneLook(m.n).name;
    }
    return '';
  }
  function missionsHTML(run, just) {
    var html = '';
    (just || []).forEach(function (m) { html += '<div class="m done"><span>✅ ' + missionText(m) + '</span><small dir="ltr">+' + m.reward + '</small></div>'; });
    DK.activeMissions(save).forEach(function (m) {
      var v = Math.min(m.n, DK.missionValue(m, run));
      html += '<div class="m"><span>' + missionText(m) + '<i class="bar"><i style="width:' + Math.round(v / m.n * 100) + '%"></i></i></span><small dir="ltr">+' + m.reward + ' ●</small></div>';
    });
    return html;
  }
  function checkMissions(run, live) {
    var done = [];
    DK.activeMissions(save).forEach(function (m) {
      if (DK.missionValue(m, run) >= m.n) {
        save.done.push(m.id); save.coins += m.reward; done.push(m);
        if (live) pop('🎯 مهمة! +' + m.reward, W / 2, 200);
        if (J) J.chime(2);
      }
    });
    return done;
  }

  function paintTitle() {
    $('tBest').textContent = fmt(save.best);
    $('tCoins').textContent = fmt(save.coins);
    $('garageDot').hidden = !DK.CARS.some(function (c) { return save.owned.indexOf(c.id) < 0 && c.price <= save.coins; });
    var html = missionsHTML(null);
    $('tMissions').innerHTML = html ? '<h3>المهمات</h3>' + html : '<h3>أنجزت كل المهمات! 👑</h3>';
  }

  /* ------------------------------------------------------------ a run */
  function start() {
    closeRound();
    G.w = DK.create(1 + Math.floor(Math.random() * 1e9), dda.level);
    G.roundOpen = true; G.fallT = 0; G.overT = 0; G.rec = []; G.recT = 0; G.needFresh = false;
    G.camZone = 0; G.zoneBlend = 0; fx.clear();
    camSnap();
    Kit.stats.round('run');
    if (J) J.engine(0.55);
    Kit.track.tier(dda.tier);
    G.coach = !save.coach;
    if (G.coach) Kit.stats.tutorial('start');
    Kit.keys.reset();
    setMode('play');
    paintHud(true);
    say('انطلق! اضغط مطولًا للالتفاف');
  }
  function closeRound() { if (G.roundOpen) { G.roundOpen = false; Kit.stats.end('quit'); } }
  function finish() {
    if (!G.roundOpen) return;
    G.roundOpen = false;
    var w = G.w, run = w.run;
    Kit.stats.end('end', run.score);
    dda.result(Math.min(1, run.corners / 10));
    var prevBest = save.best, newBest = run.score > save.best && (prevBest > 0 || run.score >= 30);
    save.runs++;
    save.coins += run.coins;
    if (run.score > save.best) save.best = run.score;
    if (w.car.progress > save.bestDist) {
      save.bestDist = Math.floor(w.car.progress);
      if (G.rec.length >= 8) { ghost = { p: G.rec.slice(0, 1500), car: save.car }; store.set('ghost', ghost); }
    }
    var just = checkMissions(run, false);
    persist();
    $('oTitle').textContent = newBest ? 'رائع!' : 'سقطت!';
    $('oNew').hidden = !newBest;
    $('oScore').textContent = fmt(run.score);
    $('oPerf').textContent = run.perfects;
    $('oCombo').textContent = run.maxCombo;
    $('oCoins').textContent = '+' + fmt(run.coins + just.reduce(function (a, m) { return a + m.reward; }, 0));
    var gap = prevBest - run.score;
    $('oLine').textContent = newBest ? (prevBest > 0 ? 'الرقم القديم كان \u2066' + fmt(prevBest) + '\u2069' : 'أول رقم قياسي لك! 🚗') :
      gap > 0 && gap <= 40 ? 'قريب جدًا! \u2066' + gap + '\u2069 نقطة فقط عن رقمك 🔥' : 'أفضل نتيجة: \u2066' + fmt(save.best) + '\u2069';
    $('oMissions').innerHTML = missionsHTML(run, just);
    var afford = DK.CARS.filter(function (c) { return save.owned.indexOf(c.id) < 0 && c.price <= save.coins; })[0];
    $('oNews').hidden = !afford;
    if (afford) $('oNews').textContent = '🚗 يمكنك شراء «' + afford.name + '» من المرآب!';
    setMode('over');
    G.overT = 0;
    G.needFresh = true;
    if (newBest && J) J.levelUp();
    say('النتيجة ' + run.score);
  }

  /* ------------------------------------------------------------ input */
  function holding() {
    if (G.testPilot) return DK.pilot(G.w);
    return Kit.keys.anyDown(['Space', 'ArrowUp', 'KeyW']) || (pointer.down && G.mode === 'play');
  }
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (G.mode === 'title' && !e.repeat && (c === 'Space' || c === 'Enter')) { e.preventDefault(); start(); }
    else if (G.mode === 'paused' && !e.repeat) {
      if (c === 'KeyP' || c === 'Escape' || c === 'Enter' || c === 'Space') resume();
      else if (c === 'KeyR') start();
    } else if (G.mode === 'over' && !e.repeat && G.overT > 0.45 && (c === 'Space' || c === 'Enter' || c === 'KeyR')) { e.preventDefault(); start(); }
    else if (G.mode === 'garage' && c === 'Escape') setMode('title');
  });
  canvas.addEventListener('pointerdown', function () {
    if (G.mode === 'over' && G.overT > 0.45) start();
  });

  /* ------------------------------------------------------------ feel */
  function pop(text, x, y, color) {
    var el = document.createElement('div');
    el.className = 'popup'; el.textContent = text; if (color) el.style.color = color;
    var r = canvas.getBoundingClientRect();
    el.style.left = (r.left + x * view.scale) + 'px'; el.style.top = (r.top + y * view.scale) + 'px';
    $('pops').appendChild(el);
    setTimeout(function () { el.remove(); }, 900);
  }
  function carScreen() { var c = G.w.car; return A.P(c.x, c.y, c.z); }
  function handle(w) {
    for (var i = 0; i < w.ev.length; i++) {
      var e = w.ev[i], p;
      switch (e.type) {
        case 'corner':
          p = carScreen();
          if (e.q === 'perfect') {
            pop((e.combo > 1 ? 'ممتاز ×' + e.combo : 'ممتاز!') + ' +' + e.pts, p[0], p[1] - 70, '#ffd23f');
            if (J) J.streak(e.combo);
            fx.burst(p[0], p[1], { count: 10, colors: ['#ffd23f', '#ff4f8f', '#38f0ff'], speed: 220, life: 0.5, size: 6, gravity: 200 });
            if (G.coach) { G.coach = false; save.coach = true; persist(); Kit.stats.tutorial('done'); }
          } else if (e.q === 'close') { pop('على الحافة! +1', p[0], p[1] - 70, '#ff8a3d'); if (J) J.whoosh(0.5); }
          else if (G.coach) { G.coach = false; save.coach = true; persist(); Kit.stats.tutorial('done'); }
          break;
        case 'turbo': p = carScreen(); pop('🔥 تيربو! النقاط ×2', p[0], p[1] - 110, '#ff4fd8'); if (J) J.engine(); shake.add(5); break;
        case 'coin': p = A.P(e.x, e.y, e.z); if (J) J.coin(w.run.coins % 8); fx.burst(p[0], p[1] - 8, { count: 5, color: '#ffd640', speed: 140, life: 0.4, size: 5, gravity: 200 }); break;
        case 'gem': p = A.P(e.x, e.y, e.z); pop('💎 +10', p[0], p[1] - 40, '#38f0ff'); if (J) J.chime(3); break;
        case 'pad': p = carScreen(); pop('⚡ سرعة! +5', p[0], p[1] - 70, '#ff8a3d'); if (J) J.whoosh(1); shake.add(4); break;
        case 'jump': if (J) J.jump(0.8); break;
        case 'land': if (J) J.land(0.6); shake.add(4); break;
        case 'zone': say(DK.zoneLook(e.zone).name); break;
        case 'gate': p = carScreen(); pop('✨ ' + DK.zoneLook(e.zone).name, p[0], p[1] - 120, '#ffffff'); if (J) J.chime(3); break;
        case 'fall':
          if (w !== G.w) break;
          G.fallT = 0.9;
          if (J) { J.whoosh(0.4); setTimeout(function () { if (J) J.fail(); }, 250); }
          shake.add(6);
          break;
      }
    }
    w.ev.length = 0;
  }

  /* ------------------------------------------------------------ HUD */
  var cache = {};
  function setT(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
  function paintHud(force) {
    if (force) cache = {};
    var w = G.w, run = w.run;
    setT('hScore', fmt(run.score));
    setT('hBest', fmt(Math.max(save.best, run.score)));
    setT('hCoins', fmt(run.coins));
    setT('hZone', DK.zoneLook(run.zone).name);
    $('hZoneFill').style.width = Math.round((w.car.progress % DK.ZONE_LEN) / DK.ZONE_LEN * 100) + '%';
    var combo = run.turboT > 0 ? 'turbo' : run.combo >= 2 ? 'combo' : '';
    if (cache.combo !== combo + run.combo) {
      cache.combo = combo + run.combo;
      $('combo').hidden = !combo;
      $('combo').className = 'combo' + (combo === 'turbo' ? ' turbo' : '');
      $('combo').textContent = combo === 'turbo' ? '🔥 تيربو! النقاط ×2' : 'سلسلة ممتازة ×' + run.combo;
    }
  }

  /* ------------------------------------------------------------ camera */
  var camT = { x: 0, y: 0 };
  function camAim() {
    var c = G.mode === 'title' || G.mode === 'garage' ? G.demo.car : G.w.car;
    // look a little ahead along the road
    camT.x = c.x + Math.cos(c.vel) * 1.5; camT.y = c.y + Math.sin(c.vel) * 1.5;
  }
  function camSnap() { var c = G.w.car; A.cam.x = c.x; A.cam.y = c.y; A.cam.z = 0; }

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    shake.update(dt);
    fx.update(dt);
    if (G.mode === 'play') updatePlay(dt);
    else if (G.mode === 'title' || G.mode === 'garage') updateDemo(dt);
    else if (G.mode === 'over') G.overT += dt;
    if (G.mode === 'play' || G.mode === 'title' || G.mode === 'garage') {
      camAim();
      var k = Math.min(1, dt * 4);
      A.cam.x += (camT.x - A.cam.x) * k; A.cam.y += (camT.y - A.cam.y) * k;
    }
    Kit.keys.endFrame(); pointer.endFrame();
  }
  function updatePlay(dt) {
    if (Kit.keys.anyPressed(['KeyP', 'Escape'])) { pause(); return; }
    if (Kit.keys.pressed('KeyR')) { start(); return; }
    var w = G.w;
    if (G.fallT > 0) {
      DK.step(w, dt, false);
      G.fallT -= dt;
      if (G.fallT <= 0) finish();
      return;
    }
    var hold = holding();
    if (hold) Kit.stats.act();
    // Respond at steering onset, even when the turn misses the corner.
    if (J && !w.car.air && hold !== w.car.hold) J.skid();
    DK.step(w, dt, hold);
    handle(w);
    // the ghost recorder: a point every tenth of a second
    G.recT += dt;
    if (G.recT >= 0.1 && G.rec.length < 1500) { G.recT -= 0.1; G.rec.push([+w.car.x.toFixed(2), +w.car.y.toFixed(2), +w.car.z.toFixed(2), +w.car.head.toFixed(2)]); }
    // the coach points at the first corner
    if (G.coach) {
      var seg = w.road.get(w.car.seg), nxt = w.road.get(w.car.seg + 1), s = DK.along(seg, w.car.x, w.car.y);
      var want = !!nxt && nxt.dir === 1, near = nxt && seg.len - s < 3.4 && w.car.hold !== want && !w.car.air;
      if (near && cache.coachWant !== want) { cache.coachWant = want; $('coach').innerHTML = want ? '<span class="sg-key">مسافة</span> اضغط مطولًا الآن!' : 'اترك الزر الآن!'; }
      $('coach').hidden = !near;
    } else $('coach').hidden = true;
    var zone = w.run.zone;
    if (zone !== G.camZone) { G.zoneBlend += dt / 1.5; if (G.zoneBlend >= 1) { G.camZone = zone; G.zoneBlend = 0; } }
    if (w.car.state === 'drive' && G.liveTick-- <= 0) { G.liveTick = 20; checkMissions(w.run, true).length && persist(); }
    paintHud(false);
  }
  G.liveTick = 0;
  function updateDemo(dt) {
    if (!G.demo || G.demo.car.state !== 'drive' || G.demo.t > 50) { G.demo = DK.create(3 + Math.floor(Math.random() * 99), 0.2); A.cam.x = 0; A.cam.y = 0; }
    DK.step(G.demo, dt, DK.pilot(G.demo));
    G.demo.ev.length = 0;
  }

  function render() {
    if ((G.mode === 'paused' || G.mode === 'over') && drawn) return;
    drawn = true;
    var w = G.mode === 'title' || G.mode === 'garage' ? G.demo : G.w;
    if (!w) return;
    var g = ctx, t = w.t, car = w.car;
    g.save();
    if (shake.x || shake.y) g.translate(shake.x, shake.y);
    A.sky(g, w === G.w ? G.camZone : w.run.zone, w === G.w ? G.zoneBlend : 0, w.run.zone, t);
    var behind = car.state === 'fall' && car.fall.behind;
    if (behind) drawCar(g, w);
    A.road(g, w.road, car.seg, t);
    var items = w.road.items;
    for (var i = items.length - 1; i >= 0; i--) if (items[i].seg <= car.seg + 22) A.item(g, items[i], w.road, t);
    if (w === G.w && save.bestDist > 20 && car.progress < save.bestDist) {
      var pt = w.road.pointAt(save.bestDist);
      if (pt) A.flag(g, pt, 'الأفضل');
    }
    // the ghost of the best run
    if (w === G.w && ghost && G.mode === 'play') {
      var gi = Math.min(ghost.p.length - 1, Math.floor(t * 10)), gp = ghost.p[gi];
      if (gp && gi < ghost.p.length - 1) A.car(g, carOf(ghost.car), gp[0], gp[1], gp[2], gp[3], 0, 0, 0.32);
    }
    if (!behind) drawCar(g, w);
    fx.draw(g);
    g.restore();
  }
  function drawCar(g, w) {
    var car = w.car, model = carOf(w === G.w ? save.car : 'red'), f = car.fall;
    if (car.state !== 'fall') A.shadow(g, car.x, car.y, car.z);
    var hover = model.kind === 'ufo' ? 0.18 + 0.06 * Math.sin(w.t * 5) : 0;
    // a puff of tyre smoke while sliding
    if (car.state === 'drive' && !car.air && Math.abs(car.slip) > 0.2 && Math.random() < 0.6) {
      var p = A.P(car.x - Math.cos(car.vel) * 0.6, car.y - Math.sin(car.vel) * 0.6, 0.1);
      fx.burst(p[0], p[1], { count: 1, color: w.run.turboT > 0 ? '#ff8a3d' : '#ffffff', speed: 40, life: 0.45, size: 9, gravity: -40 });
    }
    A.car(g, model, car.x, car.y, car.z + hover, car.head, f ? f.pitch : 0, f ? f.roll : 0, 1);
  }

  /* ------------------------------------------------------------ pause, menus, garage */
  function pause() { if (G.mode === 'play' && G.fallT <= 0) { setMode('paused'); say('استراحة'); } }
  function resume() { if (G.mode === 'paused') { Kit.keys.reset(); setMode('play'); } }
  function toMenu() { closeRound(); setMode('title'); }
  Kit.lifecycle({ pause: pause, reset: function () { pointer.reset(); } });

  function openGarage() { closeRound(); setMode('garage'); paintGarage(); }
  function paintGarage() {
    $('gCoins').textContent = fmt(save.coins);
    var html = '';
    DK.CARS.forEach(function (c) {
      var have = save.owned.indexOf(c.id) >= 0, on = save.car === c.id;
      html += '<button type="button" class="car' + (on ? ' on' : '') + (!have && c.price > save.coins ? ' cant' : '') + '" data-id="' + c.id + '">' +
        '<canvas width="180" height="135"></canvas><span>' + c.name + '</span><small dir="ltr">' + (on ? '✓' : have ? 'اختر' : '● ' + fmt(c.price)) + '</small></button>';
    });
    $('cars').innerHTML = html;
    var cv = $('cars').querySelectorAll('canvas');
    for (var i = 0; i < cv.length; i++) A.preview(cv[i].getContext('2d'), DK.CARS[i], 180, 135, 0.5);
  }
  function garageClick(id) {
    var c = carOf(id);
    if (save.owned.indexOf(id) < 0) {
      if (c.price > save.coins) { if (J) J.error(); return; }
      save.coins -= c.price; save.owned.push(id);
      if (J) J.levelUp();
    } else if (J) J.select();
    save.car = id;
    persist();
    paintGarage();
  }
  function on(id, fn) { $(id).addEventListener('click', function (e) { if (J) J.tap(); fn(); if (e.detail > 0) e.currentTarget.blur(); }); }
  on('btnPlay', start);
  on('btnAgain', start);
  on('btnRestart', start);
  on('btnResume', resume);
  on('btnMenu', toMenu);
  on('btnOverMenu', toMenu);
  on('btnPause', pause);
  on('btnGarage', openGarage);
  on('btnOverGarage', openGarage);
  on('garageBack', function () { setMode('title'); });
  $('cars').addEventListener('click', function (e) { var b = e.target.closest('.car'); if (b) garageClick(b.dataset.id); });

  /* ------------------------------------------------------------ boot */
  var NO_CAR = { x: 0, y: 0, z: 0, progress: 0, head: 0, turning: 0, state: 'none' };
  G.demo = DK.create(5, 0.2);
  Kit.loop(update, render, { paused: function () { return G.mode !== 'play'; } });
  setMode('title');
  window.__game = {
    get mode() { return G.mode; },
    // the live car of the current run (a fresh run builds a new one)
    get car() { return G.w ? G.w.car : NO_CAR; },
    get state() { var w = G.w; return { mode: G.mode, score: w ? w.run.score : 0, coins: w ? w.run.coins : 0, perfects: w ? w.run.perfects : 0, combo: w ? w.run.combo : 0, corners: w ? w.run.corners : 0, progress: w ? w.car.progress : 0 }; },
    get run() { return G.w; },
    pilot: function (on) { G.testPilot = !!on; },
    debug: { stepN: function (n) { for (var i = 0; i < n; i++) update(1 / 60); render(); } }
  };
  Kit.ready();
})();

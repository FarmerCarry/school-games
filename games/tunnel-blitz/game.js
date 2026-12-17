/* نفق السرعة — screens, steering, the camera, sounds, the shop, missions, saves and play
 * statistics around the pure rules (engine.js) and the drawing (art.js). Kit.dda sets how wide
 * the gaps are and how far apart the rows come at every run start. */
(function () {
  'use strict';
  var Kit = window.Kit, TB = window.TB, A = TB.art, J = Kit.juice;
  var W = A.W, H = A.H, PI = Math.PI;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  var fmt = Kit.fmt;

  var canvas = $('game');
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { if (screen !== 'play') drawn = false; } });
  var ctx = view.ctx;
  var pointer = Kit.pointer(view);
  var fx = Kit.particles(), shake = Kit.shake({ decay: 3.2 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('tunnel-blitz');
  var saveUI = Kit.saveStatus({ retry: persist });
  var save = TB.loadSave(store.get('save', null));
  function persist() {
    if (store.set('save', save) === false) { saveUI.failed(); return false; }
    saveUI.saved();
    return true;
  }
  var dda = Kit.dda('tunnel-blitz', { id: 'main', target: 0.7 });
  var from = 1;   // the zone the next run starts in
  function shipOf(id) { for (var i = 0; i < TB.SHIPS.length; i++) if (TB.SHIPS[i].id === id) return TB.SHIPS[i]; return TB.SHIPS[0]; }

  /* ------------------------------------------------------------ state */
  var screen = 'title', run = null, attract = null, roundOpen = false, crashT = 0, drawn = false, live = null;
  var coach = false, coachT = 0, banner = null, missionTick = 0, passedBest = false, lastWhoosh = 0;
  var steerIn = 0, squash = 0, flashOn = 0, testHooks = { invincible: false, autopilot: false };

  function newRun(zone, seed) {
    return TB.create({ seed: seed || 1 + Math.floor(Math.random() * 1e9), zone: zone, dial: dda.level });
  }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'title', shop: 'shop', missions: 'missions', pause: 'pause', over: 'over' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('hud').hidden = !(s === 'play' || s === 'pause' || s === 'over');
    $('pauseBtn').hidden = s !== 'play';
    document.body.dataset.screen = s;
    drawn = false;
    if (s === 'title') paintTitle();
    if (s === 'play' && document.hasFocus()) focusCanvas();
  }
  function focusCanvas() { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  function say(t) { $('live').textContent = t; }

  function paintTitle() {
    $('tBest').textContent = LTR(fmt(save.best)) + ' م';
    $('tZone').textContent = save.bestZone;
    $('tOrbs').textContent = fmt(save.orbs);
    $('shopDot').hidden = !cheapestAffordable();
    $('missionDot').hidden = !TB.activeMissions(save).length;
    var n = Math.min(save.bestZone, 12);
    $('warp').hidden = n < 2;
    if (from > n) from = 1;
    var html = '';
    for (var k = 1; k <= n; k++) html += '<button type="button" data-zone="' + k + '"' + (k === from ? ' class="on"' : '') + ' aria-label="المنطقة ' + k + '">' + k + '</button>';
    $('warpList').innerHTML = html;
  }
  function cheapestAffordable() {
    return TB.SHIPS.concat(TB.STYLES).some(function (it) {
      var owned = save.ships.indexOf(it.id) >= 0 || save.styles.indexOf(it.id) >= 0;
      return !owned && it.price <= save.orbs;
    });
  }

  /* ------------------------------------------------------------ a run */
  function start() {
    closeRound();
    run = newRun(from);
    roundOpen = true; crashT = 0; passedBest = save.best < 60; banner = null; fx.clear();
    Kit.stats.round(from === 1 ? 'endless' : 'z' + from);
    Kit.track.tier(dda.tier);
    coach = !save.coach; coachT = 0;
    if (coach) Kit.stats.tutorial('start');
    $('coach').hidden = !coach;
    Kit.keys.reset();
    setScreen('play');
    var Z = TB.zone(from);
    showBanner(from === 1 ? 'انطلق!' : 'المنطقة ' + LTR(from), Z.name, '#19e6ff', 1.3);
    say('بدأت الرحلة في ' + Z.name);
    if (J) J.whoosh(0.6);
    paintHud(true);
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function crash() {
    if (!roundOpen) return;
    roundOpen = false;
    var st = run, flown = st.D - st.D0;
    Kit.stats.end('end', st.score);
    if (st.startZone === 1) dda.result(Math.min(1, flown / 300));
    var best = st.score > save.best;
    var prevBest = save.best;
    save.runs++;
    save.orbs += st.orbs; save.orbsTotal += st.orbs; save.closeTotal += st.close;
    if (best) save.best = st.score;
    if (st.zone > save.bestZone) save.bestZone = st.zone;
    var done = checkMissions(true);
    persist();
    // the result card
    $('overTitle').textContent = best ? 'رحلة رائعة!' : 'اصطدمت!';
    $('newBest').hidden = !best;
    $('oScore').textContent = fmt(st.score);
    $('oZone').textContent = st.zone;
    $('oOrbs').textContent = fmt(st.orbs);
    $('oClose').textContent = st.close;
    var gap = prevBest - st.score;
    $('oLine').textContent = best ? (prevBest > 0 ? 'الرقم القديم كان ' + LTR(fmt(prevBest)) + ' م' : 'أول رحلة لك! 🚀') :
      gap > 0 && gap <= 60 ? 'قريب جدًا! ' + LTR(fmt(gap)) + ' م فقط عن رقمك 🔥' : 'أفضل رحلة لك: ' + LTR(fmt(save.best)) + ' م';
    var mh = '';
    TB.activeMissions(save).forEach(function (i) { mh += missionRow(i, st, false); });
    done.forEach(function (i) { mh = missionRow(i, st, true) + mh; });
    $('oMissions').innerHTML = mh;
    var afford = cheapestAffordable();
    $('oNews').hidden = !afford;
    $('oNews').textContent = '🛸 لديك ما يكفي لشراء شيء جديد من المتجر!';
    if (best && J) setTimeout(function () { J.levelUp(); }, 500);
  }
  function missionRow(i, st, done) {
    var m = TB.MISSIONS[i], v = Math.min(m.n, TB.missionValue(m, save, runInfo(st)));
    return '<div class="m' + (done ? ' done' : '') + '"><span>' + (done ? '✅ ' : '🎯 ') + missionText(m) + '</span><span dir="ltr">' + (done ? '+' + m.reward + ' ●' : v + '/' + m.n) + '</span></div>';
  }
  function runInfo(st) {
    if (!st) return {};
    return { score: st.score, orbs: st.orbs, close: st.close, zone: st.zone, magnets: st.magnets, shields: st.shields, boosts: st.boosts, overs: st.overs };
  }
  function missionText(m) {
    var n = LTR(fmt(m.n));
    switch (m.kind) {
      case 'dist': return 'طِر ' + n + ' م في رحلة واحدة';
      case 'orbsRun': return 'اجمع ' + n + ' كرة ضوء في رحلة';
      case 'closeRun': return 'مُرّ على الحافة ' + n + ' مرات في رحلة';
      case 'zone': return 'صِل إلى المنطقة ' + n;
      case 'runs': return 'العب ' + n + ' رحلات';
      case 'orbsTotal': return 'اجمع ' + n + ' كرة ضوء في المجموع';
      case 'closeTotal': return 'مُرّ على الحافة ' + n + ' مرة في المجموع';
      case 'magnet': return 'التقط المغناطيس 🧲 ' + (m.n > 1 ? n + ' مرات' : '');
      case 'shield': return 'التقط الدرع 🛡️';
      case 'boost': return 'التقط السهم الذهبي ' + n + ' مرات في رحلة';
      case 'over': return 'أشعل الأوفردرايف 🌈 ' + (m.n > 1 ? n + ' مرات في رحلة' : '');
    }
    return '';
  }
  // Finished missions pay at once. live: during a run (one-run goals only show a toast)
  function checkMissions(final) {
    var done = [], info = runInfo(run);
    TB.activeMissions(save).forEach(function (i) {
      var m = TB.MISSIONS[i];
      if (TB.missionValue(m, save, info) >= m.n) {
        save.mdone[i] = 1; save.orbs += m.reward; done.push(i);
        if (!final) pop('🎯 مهمة! +' + m.reward, W / 2, 210, '#7dff3a');
        if (J) J.chime(2);
      }
    });
    if (done.length && !final) persist();
    return done;
  }

  /* ------------------------------------------------------------ events → feel */
  function handle(st) {
    for (var i = 0; i < st.ev.length; i++) {
      var e = st.ev[i];
      switch (e.type) {
        case 'orb':
          if (J) J.coin(Math.min(8, st.orbs % 9));
          burst(A.SHIP_X, A.SHIP_Y - 16, 6, '#ffd640', 160);
          break;
        case 'close':
          pop(e.combo > 1 ? 'على الحافة! ×' + e.combo : 'على الحافة! +5', A.SHIP_X, A.SHIP_Y - 70, '#8ff4ff');
          if (J) J.streak(e.combo);
          break;
        case 'over':
          showBanner('أوفردرايف! 🌈', 'حطّم كل شيء!', '#ff4fd8', 1.3);
          if (J) J.levelUp();
          flash();
          break;
        case 'zone':
          var Z = TB.zone(e.zone);
          showBanner('المنطقة ' + LTR(e.zone), Z.name, A.rgba(TB.THEMES[Z.theme].col, 1), 1.8);
          say('المنطقة ' + e.zone);
          if (J) J.chime(3);
          if (e.zone > save.bestZone) { save.bestZone = e.zone; persist(); }
          break;
        case 'shield': pop('🛡️ درع!', A.SHIP_X, A.SHIP_Y - 70, '#8ff4ff'); if (J) J.chime(1); break;
        case 'magnet': pop('🧲 مغناطيس!', A.SHIP_X, A.SHIP_Y - 70, '#ff8a9a'); if (J) J.chime(2); break;
        case 'boost': pop('⚡ انطلاق! +30', A.SHIP_X, A.SHIP_Y - 70, '#ffd640'); if (J) J.whoosh(1); shake.add(6); break;
        case 'smash': burst(A.SHIP_X, A.SHIP_Y - 60, 14, '#ffffff', 420); if (J) J.impact(0.5); shake.add(5); break;
        case 'shieldBreak': burst(A.SHIP_X, A.SHIP_Y - 20, 20, '#8ff4ff', 380); if (J) J.impact(0.8); shake.add(10); pop('نجوت! 🛡️', A.SHIP_X, A.SHIP_Y - 90, '#8ff4ff'); break;
        case 'pass':
          if (st.t - lastWhoosh > 0.3) { lastWhoosh = st.t; if (J && st === run) J.whoosh(Math.min(1, st.v / 40)); }
          break;
        case 'crash':
          if (st !== run) break;
          burst(A.SHIP_X, A.SHIP_Y - 10, 40, '#ffffff', 520); burst(A.SHIP_X, A.SHIP_Y - 10, 30, '#ff5a7a', 360);
          shake.add(22); flash();
          if (J) { J.impact(1); setTimeout(function () { if (J) J.fail(); }, 180); }
          crashT = 0.75;
          break;
      }
    }
    st.ev.length = 0;
  }
  function burst(x, y, n, color, speed) { fx.burst(x, y, { count: n, color: color, speed: speed, life: 0.6, size: 6, gravity: 300 }); }
  function flash() { if (Kit.motion.reduced()) return; var f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  function pop(text, x, y, color) {
    var el = document.createElement('div');
    el.className = 'popup'; el.textContent = text; el.style.color = color || '#ffd640';
    var r = canvas.getBoundingClientRect();
    el.style.left = (r.left + x * view.scale) + 'px'; el.style.top = (r.top + y * view.scale) + 'px';
    $('pops').appendChild(el);
    setTimeout(function () { el.remove(); }, 900);
  }
  function showBanner(title, sub, color, t) {
    banner = { t: t };
    $('bannerTitle').textContent = title; $('bannerSub').textContent = sub || '';
    $('banner').style.setProperty('--bc', color || '#19e6ff');
    $('banner').hidden = false;
    Kit.retrigger($('banner'), 'pop');
  }

  /* ------------------------------------------------------------ the HUD */
  var hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function setHidden(id, v) { if (hudCache['h' + id] !== v) { hudCache['h' + id] = v; $(id).hidden = v; } }
  function paintHud(force) {
    if (force) hudCache = {};
    var st = run;
    if (!st) return;
    var Z = TB.zone(st.zone);
    setText('zoneName', 'المنطقة ' + LTR(st.zone) + ' · ' + Z.name);
    $('zoneFill').style.width = Math.round(Kit.clamp((st.D - Z.start) / Z.len, 0, 1) * 100) + '%';
    $('zoneFill').style.background = A.rgba(TB.THEMES[Z.theme].col, 1);
    setText('score', fmt(st.score));
    setText('best', fmt(Math.max(save.best, st.score)));
    setText('orbs', fmt(st.orbs));
    setHidden('pwShield', !st.shield);
    setHidden('pwMagnet', !(st.magnetT > 0));
    if (st.magnetT > 0) $('magnetFill').style.width = Math.round(st.magnetT / TB.MAGNET_S * 100) + '%';
    setHidden('pwOver', !(st.overT > 0));
    setHidden('pwCombo', !(st.combo > 0 && st.overT <= 0));
    if (st.combo > 0) setText('pwCombo', '⚡ ' + st.combo + '/3 على الحافة');
  }

  /* ------------------------------------------------------------ steering */
  function readSteer() {
    var s = 0;
    if (Kit.keys.anyDown(['ArrowLeft', 'KeyA'])) s -= 1;
    if (Kit.keys.anyDown(['ArrowRight', 'KeyD'])) s += 1;
    if (pointer.down && screen === 'play') s += pointer.x < W / 2 ? -1 : 1;
    return Kit.clamp(s, -1, 1);
  }

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    shake.update(dt);
    if (screen === 'play') updatePlay(dt);
    else if (screen === 'title' || screen === 'shop' || screen === 'missions') updateAttract(dt);
    if (banner) { banner.t -= dt; if (banner.t <= 0) { banner = null; $('banner').hidden = true; } }
    updateFx(dt);
    Kit.keys.endFrame(); pointer.endFrame();
  }
  function updateFx(dt) { fx.update(dt); }
  function updatePlay(dt) {
    var st = run;
    if (crashT > 0) {
      crashT -= dt;
      if (crashT <= 0) { crashT = 0; setScreen('over'); }
      return;
    }
    if (Kit.keys.anyPressed(['KeyP', 'Escape'])) { pause(); return; }
    if (Kit.keys.pressed('KeyR')) { start(); return; }
    steerIn = testHooks.autopilot ? TB.pilot(st) : readSteer();
    if (steerIn !== 0) { Kit.stats.act(); if (coach) { coachT += dt; if (coachT > 0.6) { coach = false; save.coach = true; persist(); Kit.stats.tutorial('done'); $('coach').hidden = true; } } }
    squash = Math.max(0, squash - dt * 4);
    if (testHooks.invincible) { st.safeT = Math.max(st.safeT, 0.2); }
    TB.step(st, dt, steerIn);
    if (!passedBest && st.score > save.best) {
      passedBest = true;
      showBanner('رقم قياسي جديد! 🏆', 'استمر!', '#ffd640', 1.4);
      if (J) J.star(3);
    }
    handle(st);
    if (!st.alive) crash();
    missionTick -= dt;
    if (missionTick <= 0 && st.alive) { missionTick = 0.4; checkMissions(false); }
    paintHud(false);
  }
  function updateAttract(dt) {
    if (!attract || !attract.alive || attract.t > 40) attract = newRun(1 + Math.floor(Math.random() * Math.min(4, save.bestZone)), 7 + Math.floor(Math.random() * 999));
    TB.step(attract, dt, TB.pilot(attract));
    attract.ev.length = 0;
  }

  function render() {
    var st = screen === 'play' || screen === 'pause' || screen === 'over' ? run : attract;
    if (!st) return;
    if (screen === 'pause' || screen === 'over') { if (drawn) return; }
    drawn = true;
    var g = ctx, Z = TB.zone(st.zone);
    var L = { theme: Z.theme, N: Z.N, style: save.style, rot: st.rot, camD: st.D - 3, t: st.t, over: st.overT };
    g.save();
    if (shake.x || shake.y) g.translate(shake.x, shake.y);
    A.tube(g, L);
    // the next zone's gate and the record ring, then everything far to near
    var nz = TB.zone(st.zone + 1);
    A.markRing(g, nz.start, L, A.rgba(TB.THEMES[nz.theme].col, 1), 'المنطقة ' + LTR(nz.k), nz.name);
    if (st === run && save.best >= 60 && !passedBest) A.markRing(g, st.D0 + save.best - st.bonus, L, '#ffd640', '🏆 الأفضل', LTR(fmt(save.best)) + ' م');
    var list = [];
    for (var i = 0; i < st.rows.length; i++) { var o = st.rows[i]; if (!o.smashed) list.push(o); }
    for (i = 0; i < st.items.length; i++) if (!st.items[i].taken) list.push(st.items[i]);
    list.sort(function (a, b) { return (b.d + (b.len || 0)) - (a.d + (a.len || 0)); });
    var shipDrawn = false, ship = shipOf(save.ship);
    for (i = 0; i < list.length; i++) {
      var it = list[i];
      if (!shipDrawn && it.d + (it.len || 0) < st.D) { drawShip(g, st, ship); shipDrawn = true; }
      if (it.kind === 'orb' || it.kind === 'shield' || it.kind === 'magnet' || it.kind === 'boost') A.item(g, it, L); else A.block(g, it, st, L);
    }
    if (!shipDrawn) drawShip(g, st, ship);
    fx.draw(g);
    g.restore();
  }
  function drawShip(g, st, ship) {
    if (!st.alive && st === run) return;
    var bank = st.rotV / TB.spinMax(st.v);
    var y = A.SHIP_Y + Math.sin(st.t * 5) * 3;
    if (st.shield) { g.fillStyle = 'rgba(80,220,255,0.18)'; g.strokeStyle = 'rgba(160,245,255,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(A.SHIP_X, y, 52, 0, PI * 2); g.fill(); g.stroke(); }
    if (st.magnetT > 0) { g.strokeStyle = 'rgba(255,90,110,' + (0.3 + 0.2 * Math.sin(st.t * 10)).toFixed(2) + ')'; g.lineWidth = 4; g.beginPath(); g.arc(A.SHIP_X, y, 64 + Math.sin(st.t * 6) * 4, 0, PI * 2); g.stroke(); }
    if (st.overT > 0 || st.boostT > 0) {
      g.fillStyle = st.overT > 0 ? 'hsla(' + ((st.t * 400) % 360) + ',100%,60%,0.35)' : 'rgba(255,210,63,0.35)';
      g.beginPath(); g.ellipse(A.SHIP_X, y + 30, 26, 70, 0, 0, PI * 2); g.fill();
    }
    A.ship(g, ship, A.SHIP_X, y, bank, st.t, 1.15);
  }

  /* ------------------------------------------------------------ pause and menus */
  function pause() {
    if (screen !== 'play' || crashT > 0) return;
    setScreen('pause');
    say('استراحة');
  }
  function resume() { if (screen === 'pause') { Kit.keys.reset(); setScreen('play'); } }
  function toMenu() { closeRound(); run = null; setScreen('title'); }
  Kit.lifecycle({ pause: pause, reset: function () { pointer.reset(); } });

  function openShop(tab) { shopTab = tab || shopTab; setScreen('shop'); paintShop(); }
  var shopTab = 'ships';
  function paintShop() {
    $('shopOrbs').textContent = fmt(save.orbs);
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('on', tabs[i].dataset.tab === shopTab);
    var list = shopTab === 'ships' ? TB.SHIPS : TB.STYLES, owned = shopTab === 'ships' ? save.ships : save.styles, cur = shopTab === 'ships' ? save.ship : save.style;
    var html = '';
    list.forEach(function (it, ix) {
      var have = owned.indexOf(it.id) >= 0, on = cur === it.id;
      html += '<button type="button" class="item' + (on ? ' on' : '') + (have ? '' : ' locked') + (!have && it.price > save.orbs ? ' cant' : '') + '" data-id="' + it.id + '">' +
        '<canvas width="160" height="120" data-ix="' + ix + '"></canvas><span>' + it.name + '</span><small dir="ltr">' + (on ? '✓' : have ? 'اختر' : '● ' + fmt(it.price)) + '</small></button>';
    });
    $('grid').innerHTML = html;
    var cvs = $('grid').querySelectorAll('canvas');
    for (i = 0; i < cvs.length; i++) {
      var c = cvs[i], g = c.getContext('2d'), it = list[+c.dataset.ix];
      if (shopTab === 'ships') { g.fillStyle = '#0a1640'; g.fillRect(0, 0, 160, 120); A.ship(g, it, 80, 58, 0, 0.4, 1.2); }
      else A.stylePreview(g, 160, 120, it.id, 0, 1.3);
    }
  }
  function shopClick(id) {
    var isShip = shopTab === 'ships', list = isShip ? TB.SHIPS : TB.STYLES, owned = isShip ? save.ships : save.styles;
    var it = list.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    if (owned.indexOf(id) < 0) {
      if (it.price > save.orbs) { if (J) J.error(); return; }
      save.orbs -= it.price; owned.push(id);
      if (J) J.coin(5);
    } else if (J) J.select();
    if (isShip) save.ship = id; else save.style = id;
    persist();
    paintShop();
  }
  function openMissions() {
    setScreen('missions');
    var html = '', n = 0;
    for (var i = 0; i < TB.MISSIONS.length; i++) if (save.mdone[i]) n++;
    $('mCount').textContent = n + '/' + TB.MISSIONS.length;
    TB.activeMissions(save).forEach(function (i) {
      var m = TB.MISSIONS[i], one = /Run$|^dist$|^magnet$|^shield$|^boost$|^over$/.test(m.kind);
      var v = one ? 0 : Math.min(m.n, TB.missionValue(m, save, {}));
      html += '<div class="mission"><span class="txt">' + missionText(m) + '</span>' +
        (one ? '' : '<span class="bar"><i style="width:' + Math.round(v / m.n * 100) + '%"></i></span>') +
        '<span class="rew" dir="ltr">+' + m.reward + ' ●</span></div>';
    });
    if (!html) html = '<div class="mission done"><span class="txt">أنجزت كل المهمات! أنت بطل النفق 🏆</span></div>';
    $('mList').innerHTML = html;
  }

  /* ------------------------------------------------------------ input */
  function on(id, fn) {
    $(id).addEventListener('click', function (e) { if (J) J.tap(); fn(e); if (e.detail > 0) e.currentTarget.blur(); });
  }
  on('playBtn', start);
  on('againBtn', start);
  on('restartBtn', start);
  on('resumeBtn', resume);
  on('menuBtn', toMenu);
  on('overMenu', toMenu);
  on('shopBtn', function () { openShop('ships'); });
  on('overShop', function () { closeRound(); openShop('ships'); });
  on('missionsBtn', openMissions);
  on('shopBack', function () { setScreen('title'); });
  on('missionsBack', function () { setScreen('title'); });
  on('pauseBtn', pause);
  $('grid').addEventListener('click', function (e) { var b = e.target.closest('.item'); if (b) shopClick(b.dataset.id); });
  document.querySelector('.tabs').addEventListener('click', function (e) { var b = e.target.closest('.tab'); if (b) { shopTab = b.dataset.tab; if (J) J.select(); paintShop(); } });
  $('warpList').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    from = +b.dataset.zone; if (J) J.select(); paintTitle();
  });
  canvas.addEventListener('pointerdown', function () { focusCanvas(); });

  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var c = e.code;
    if (screen === 'title' && (c === 'Enter' || c === 'Space')) { e.preventDefault(); start(); }
    else if (screen === 'over' && (c === 'Enter' || c === 'Space' || c === 'KeyR')) { e.preventDefault(); start(); }
    else if (screen === 'pause') {
      if (c === 'KeyP' || c === 'Escape' || c === 'Enter' || c === 'Space') { e.preventDefault(); resume(); }
      else if (c === 'KeyR') start();
    } else if ((screen === 'shop' || screen === 'missions') && c === 'Escape') setScreen('title');
  });

  /* ------------------------------------------------------------ boot */
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  setScreen('title');
  Object.defineProperty(window, '__game', { configurable: true, value: {
    get state() {
      var st = run;
      return { screen: screen, D: st ? st.D - st.D0 : 0, rot: st ? st.rot : 0, score: st ? st.score : 0, orbsRun: st ? st.orbs : 0,
        zone: st ? st.zone : 0, alive: st ? st.alive : false, steer: steerIn, from: from, crashing: crashT > 0 };
    },
    get run() { return run; },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    invincible: function (on) { testHooks.invincible = !!on; },
    autopilot: function (on) { testHooks.autopilot = !!on; }
  } });
  Kit.ready();
})();

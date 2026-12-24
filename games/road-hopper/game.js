/* عبور الطريق — screens, input, the camera, sounds and pops, missions, characters, the prize
 * machine and saves, around the rules (engine.js) and the drawing (art.js). One run is one
 * Kit.stats round. */
(function () {
  'use strict';
  var Kit = window.Kit, RH = window.RH, A = RH.art, J = Kit.juice, M = Math;
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game');
  var dirty = true;
  function invalidate() { dirty = true; }
  var view = Kit.fit(canvas, A.W, A.H, { alpha: false, maxDpr: 1.5, onResize: invalidate });
  canvas.addEventListener('contextrestored', invalidate);
  var g = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 6 });
  Kit.muteButton();
  var fmt = Kit.fmt;

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('road-hopper');
  var save = RH.loadSave(store.get('save', null), function (k) { return store.get(k, undefined); });
  var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() { if (store.set('save', save) === false) { saveUI.failed(); return false; } saveUI.saved(); return true; }
  var dda = Kit.dda('road-hopper', { id: 'main', target: 0.6 });
  var rand = function () { return M.random(); };
  function fillMissions() { while (save.missions.length < 3) save.missions.push(RH.newMission(rand, save.missions, save.level)); }
  fillMissions();
  var CHAR = {}; RH.CHARS.forEach(function (c) { CHAR[c.id] = c; });

  /* ------------------------------------------------------------ state */
  var screen = 'title', from = 'title', G = { w: null, open: false, overT: 0, landT: 0, held: {}, heldT: {}, frames: 0, tips: {} };
  var demo = RH.create(7, 0.2);
  var SCREENS = { title: 'scrTitle', pause: 'scrPause', over: 'scrOver', chars: 'scrChars', machine: 'scrMachine' };
  function setScreen(s) {
    screen = s;
    invalidate();
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('hud').hidden = !(s === 'play' || s === 'pause');
    document.body.dataset.screen = s;
    if (s === 'title') paintTitle();
    if (s === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function say(t) { $('live').textContent = t; }
  function giftReady() { return save.stats.games > 0 && Date.now() - save.giftAt >= RH.GIFT_MS; }
  function paintTitle() {
    $('tBest').textContent = fmt(save.best);
    $('tCoins').textContent = fmt(save.coins);
    $('tCount').textContent = save.owned.length + '/' + RH.CHARS.length;
    $('cpName').textContent = CHAR[save.sel].name;
    $('machDot').hidden = !(save.coins >= RH.MACHINE_COST && RH.machineLeft(save).length);
    $('tGift').hidden = !giftReady();
  }

  /* ------------------------------------------------------------ a run */
  function start() {
    closeRound();
    G.w = RH.create(1 + M.floor(M.random() * 1e9), dda.level);
    G.w.god = !!G.god;
    G.open = true; G.overT = 0; G.landT = 0; G.deadShown = false; G.warned = false; G.lastBest = 0; G.cue = false;
    G.firstRun = save.tipRuns === 0;
    if (G.firstRun) Kit.stats.tutorial('start');
    G.tips = {}; G.hopsRun = 0;
    A.cam.row = -1; A.cam.x = 0;
    fx.clear();
    Kit.stats.round('endless');
    Kit.track.tier(dda.tier);
    Kit.keys.reset();
    paintHud(true);
    setScreen('play');
    hint(save.tipRuns < 3 ? (matchMedia('(pointer: coarse)').matches
      ? 'المس أمامك لتقفز!' : 'اضغط <kbd>↑</kbd> لتقفز إلى الأمام!') : '');
    say('انطلق! اضغط السهم للأعلى للقفز');
  }
  function closeRound() { if (G.open) { G.open = false; Kit.stats.end('quit'); } }
  var REASONS = { car: 'دهستك سيارة! 🚗', water: 'سقطت في النهر! 💦', train: 'صدمك القطار! 🚂', hawk: 'خطفك الصقر! 🦅', edge: 'جرفك النهر! 🌊' };
  function finish() {
    if (!G.open) return;
    G.open = false;
    var w = G.w, score = w.best, prevBest = save.best;
    Kit.stats.end('end', score);
    dda.result(M.min(1, score / 45));
    save.stats.games++;
    save.stats.hops += w.stats.hops;
    save.stats.coinsAll += w.coins;
    if (w.hero.dead === 'water' || w.hero.dead === 'edge') save.stats.splash++;
    save.coins += w.coins;
    var newBest = score > prevBest;
    if (newBest) save.best = score;
    if (save.tipRuns < 3 && ++save.tipRuns === 3) Kit.stats.tutorial('done');
    // missions
    var done = [], vals = { score: score, roads: w.stats.roads, rivers: w.stats.rivers, rails: w.stats.rails, logs: w.stats.logs, coins: w.coins, near: w.stats.near, powers: w.stats.powers };
    save.missions.forEach(function (m) {
      var v = vals[m.t] || 0;
      m.p = RH.MISSIONS[m.t].max ? M.max(m.p, v) : m.p + v;
      if (m.p >= m.n) { m.p = m.n; m.done = true; done.push(m); save.coins += m.rw; }
    });
    var shown = save.missions.slice();
    save.missions = save.missions.filter(function (m) { return !m.done; });
    if (done.length) { save.mdone = (save.mdone || 0) + done.length; save.level = M.min(4, M.floor(save.mdone / 3)); }
    fillMissions();
    // characters won by playing
    var won = RH.earned(save);
    won.forEach(function (c) { save.owned.push(c.id); });
    persist();
    $('oReason').textContent = REASONS[w.hero.dead] || 'انتهت الجولة!';
    $('oScore').textContent = fmt(score);
    $('oBest').textContent = fmt(save.best);
    $('oCoins').textContent = '+' + (w.coins + done.reduce(function (a, m) { return a + m.rw; }, 0));
    $('oNew').hidden = !(newBest && prevBest > 0);
    $('oUnlock').hidden = !won.length;
    if (won.length) $('oUnlock').textContent = '🎉 شخصية جديدة: ' + won.map(function (c) { return c.name; }).join('، ');
    $('oMissions').innerHTML = missionsHTML(shown);
    $('oGift').hidden = !giftReady();
    $('oMachine').hidden = !(save.coins >= RH.MACHINE_COST && RH.machineLeft(save).length);
    G.overT = 0;
    setScreen('over');
    $('roundRecap').scrollTop = 0;
    if (newBest && prevBest > 0 && J) J.levelUp();
    else if (done.length && J) J.chime(3);
    say((REASONS[w.hero.dead] || '') + ' النتيجة ' + score);
  }
  function missionsHTML(list) {
    return list.map(function (m) {
      var pct = M.round(M.min(1, m.p / m.n) * 100);
      return '<div class="mi' + (m.done ? ' done' : '') + '"><span>' + (m.done ? '✅ ' : '') + RH.missionText(m) + '</span><small>' + (m.done ? '+' + m.rw + ' 🪙' : m.p + '/' + m.n) + '</small><div class="bar"><i style="width:' + pct + '%"></i></div></div>';
    }).join('');
  }

  /* ------------------------------------------------------------ HUD */
  var cache = {};
  function setT(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
  function paintHud(force) {
    if (force) cache = {};
    var w = G.w; if (!w) return;
    setT('hScore', fmt(w.best));
    setT('hBest', fmt(M.max(save.best, w.best)));
    setT('hCoins', fmt(w.coins));
    var h = w.hero, p = (h.magnet > 0 ? '<span>🧲 ' + M.ceil(h.magnet) + '</span>' : '') + (h.shield ? '<span>🛡️ درع</span>' : '');
    if (cache.powers !== p) { cache.powers = p; $('powers').innerHTML = p; }
    var hawk = RH.hawk(w) > 0;
    if (cache.hawk !== hawk) { cache.hawk = hawk; $('warn').hidden = !hawk; }
    var combo = w.combo >= 5 && w.t - w.lastHop < 0.7 ? 'سلسلة ×' + w.combo : '';
    if (cache.combo !== combo) { cache.combo = combo; $('combo').hidden = !combo; $('combo').textContent = combo; }
  }
  function hint(html) { var el = $('hint'); el.hidden = !html; if (html) el.innerHTML = html; }
  var bannerT = 0;
  function banner(html, life) { var b = $('banner'); b.innerHTML = html; b.hidden = false; bannerT = life || 1.6; }
  function pop(text, x, y, color) {
    var el = document.createElement('div');
    el.className = 'pop'; el.textContent = text; if (color) el.style.color = color;
    var r = canvas.getBoundingClientRect();
    el.style.left = (r.left + x * view.scale) + 'px'; el.style.top = (r.top + y * view.scale) + 'px';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 800);
  }
  function heroScreen() { var p = RH.heroPos(G.w); return [A.sx(p.x), A.sy(p.row) - 40 - p.z * 70]; }

  /* ------------------------------------------------------------ events: sound, pops, missions */
  var TIPS = { road: 'انتبه للسيارات! انتظر الفراغ ثم اقفز 🚗', river: 'لا تسبح! اقفز على الجذوع وأوراق الزنبق 🪵', rail: 'الضوء الأحمر يعني أن القطار قادم! 🚦' };
  function handle(w) {
    for (var i = 0; i < w.ev.length; i++) {
      var e = w.ev[i], p;
      switch (e.type) {
        case 'hop':
          if (J) J.jump(0.35 + M.random() * 0.1);
          Kit.stats.act();
          if (e.dir === 'up' && ++G.hopsRun === 3 && save.tipRuns < 3) hint('');
          break;
        case 'bump': if (J) J.tap(); shake.add(2); break;
        case 'cross':
          Kit.track.hit();
          break;
        case 'coin':
          p = heroScreen();
          if (J) J.coin(w.coins % 8);
          fx.burst(p[0], p[1], { count: 8, color: '#ffd23f', speed: 160, life: 0.4, size: 5, gravity: 300 });
          break;
        case 'power':
          p = heroScreen();
          pop({ magnet: '🧲 مغناطيس!', shield: '🛡️ درع!', rocket: '🚀 صاروخ!' }[e.kind], p[0], p[1] - 40, '#ffffff');
          if (J) J.levelUp();
          if (e.kind === 'rocket') shake.add(5);
          break;
        case 'shield': p = heroScreen(); pop('🛡️ نجوت!', p[0], p[1] - 40, '#3ec1ff'); if (J) J.impact(0.7); shake.add(5); break;
        case 'near': p = heroScreen(); pop('قريب جدًا!', p[0], p[1] - 50, '#ff8c2e'); if (J) J.whoosh(0.5); break;
        case 'combo': p = heroScreen(); pop('سلسلة ×' + e.n + '! +2 🪙', p[0], p[1] - 60, '#ffd23f'); if (J) J.streak(M.min(8, e.n / 10)); break;
        case 'gate':
          banner(e.row + ' صفًّا! 🎉' + (e.row % RH.THEME_ROWS === 0 ? '<small>' + RH.THEMES[e.theme] + '</small>' : ''), 1.6);
          if (J) J.levelUp();
          break;
        case 'land': if (J) J.land(0.8); shake.add(6); break;
        case 'die':
          Kit.track.miss();
          p = heroScreen();
          if (e.cause === 'water' || e.cause === 'edge') { fx.burst(p[0], p[1] + 30, { count: 30, colors: ['#ffffff', '#9fe7ff', '#44c6ff'], speed: 260, life: 0.7, size: 7, gravity: 600 }); if (J) J.splash(); }
          else if (e.cause === 'hawk') { if (J) J.whoosh(1); }
          else { shake.add(e.cause === 'train' ? 14 : 9); fx.burst(p[0], p[1], { count: 20, colors: ['#ffffff', '#ffd23f', '#ff4d6d'], speed: 300, life: 0.5, size: 6 }); if (J) { J.impact(1); J.fail(); } }
          hint('');
          break;
      }
    }
    // first-time tips for each kind of lane
    if (save.tipRuns < 3 && !w.hero.dead) {
      var next = RH.row(w, w.hero.row + 1);
      if (next && TIPS[next.type] && !G.tips[next.type] && !save['tip_' + next.type]) {
        G.tips[next.type] = true; save['tip_' + next.type] = 1;
        hint(TIPS[next.type]);
        G.tipT = 3;
      }
    }
    w.ev.length = 0;
  }

  /* ------------------------------------------------------------ input */
  var KEYS = { up: ['ArrowUp', 'KeyW', 'Space'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'] };
  function readKeys(dt) {
    var K = Kit.keys, w = G.w;
    for (var d in KEYS) {
      if (K.anyPressed(KEYS[d])) { RH.hop(w, d); G.heldT[d] = 0; }
      else if (K.anyDown(KEYS[d])) {
        // held: keep hopping at the hop's own pace
        G.heldT[d] = (G.heldT[d] || 0) + dt;
        if (G.heldT[d] > 0.16 && w.hero.hop === 0 && !w.hero.queue) RH.hop(w, d);
      } else G.heldT[d] = 0;
    }
  }
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var c = e.code;
    if (screen === 'title') {
      if (c === 'Enter' || c === 'Space' || c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); start(); }
      else if (c === 'ArrowLeft' || c === 'ArrowRight') cycle(c === 'ArrowLeft' ? 1 : -1);
    } else if (screen === 'pause' && (c === 'KeyP' || c === 'Escape' || c === 'Enter' || c === 'Space')) { e.preventDefault(); resume(); }
    else if (screen === 'over' && G.overT > 0.35 && (c === 'Enter' || c === 'Space' || c === 'ArrowUp' || c === 'KeyW' || c === 'KeyR')) { e.preventDefault(); start(); }
    else if ((screen === 'chars' || screen === 'machine') && c === 'Escape') back();
  });
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !G.w || e.button !== 0) return;
    var p = view.toLogical(e.clientX, e.clientY), h = heroScreen(), dx = p.x - h[0], dy = p.y - (h[1] + 30);
    var dir = M.abs(dy) > M.abs(dx) * 0.7 || M.abs(dx) < 50 ? (dy < 0 ? 'up' : 'down') : dx > 0 ? 'right' : 'left';
    RH.hop(G.w, dir);
  });

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    G.frames++;
    fx.update(dt); shake.update(dt);
    if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').hidden = true;
    if (screen === 'over') G.overT += dt;
    if (screen === 'title' || screen === 'chars' || screen === 'machine') { stepDemo(dt); Kit.keys.endFrame(); return; }
    if (screen !== 'play' || !G.w) { Kit.keys.endFrame(); return; }
    if (Kit.keys.anyPressed(['KeyP', 'Escape'])) { pause(); Kit.keys.endFrame(); return; }
    if (Kit.keys.pressed('KeyR')) { start(); Kit.keys.endFrame(); return; }
    var w = G.w, h = w.hero;
    if (!h.dead) readKeys(dt);
    var wasHop = h.hop > 0;
    RH.step(w, dt);
    if (wasHop && h.hop === 0 && !h.dead) G.landT = 0.12;
    if (G.landT > 0) G.landT -= dt;
    if (G.tipT > 0 && (G.tipT -= dt) <= 0 && save.tipRuns >= 0 && G.hopsRun >= 3) hint('');
    // the hawk warning is a cue: the next input is a reaction
    var hk = RH.hawk(w);
    if (hk > 0 && !G.cue) { G.cue = true; Kit.track.cue(); if (J) J.countdown(); }
    if (hk === 0) G.cue = false;
    handle(w);
    // the camera follows the hero forward and a little back
    var pos = RH.heroPos(w), target = pos.row;
    A.cam.row += (target - A.cam.row) * M.min(1, dt * (h.rocket > 0 ? 10 : 5));
    paintHud(false);
    if (h.dead && h.deadT > (h.dead === 'hawk' ? 1.3 : 0.9)) finish();
    Kit.keys.endFrame();
  }
  function stepDemo(dt) {
    var w = demo;
    if (w.hero.dead && w.hero.deadT > 1) { demo = RH.create(1 + M.floor(M.random() * 1e6), 0.2); w = demo; }
    var d = RH.pilot(w); if (d) RH.hop(w, d);
    RH.step(w, dt);
    w.ev.length = 0;
    A.cam.row += (RH.heroPos(w).row - A.cam.row) * M.min(1, dt * 4);
  }

  function render() {
    // The frozen round has no new frames once the last particles settle.
    if (!dirty && (screen === 'pause' || screen === 'over')) return;
    dirty = !!(fx.list.length || shake.x || shake.y);
    var w = screen === 'title' || screen === 'chars' || screen === 'machine' ? demo : G.w;
    if (!w) return;
    var t = w.t, sel = w === demo ? 'chick' : save.sel;
    if (w === demo) sel = RH.CHARS[M.floor(t / 6) % RH.CHARS.length].id;
    if (screen === 'title') sel = save.sel;
    g.save();
    if (shake.x || shake.y) g.translate(shake.x, shake.y);
    var top = M.ceil(A.cam.row + (A.HERO_Y + A.CH) / A.CH), bottom = M.floor(A.cam.row - (A.H - A.HERO_Y + A.CH) / A.CH);
    RH.ensure(w, top + 2);
    for (var r = top; r >= bottom; r--) A.ground(g, r < 0 ? { n: r, type: 'grass' } : RH.row(w, r), t);
    var pos = RH.heroPos(w), hr = M.round(pos.row);
    for (var r2 = top; r2 >= M.max(0, bottom); r2--) {
      A.things(g, w, RH.row(w, r2), t);
      if (r2 === hr) drawHero(w, pos, sel, t);
    }
    if (hr < M.max(0, bottom) || hr > top) drawHero(w, pos, sel, t);
    // the hawk: a shadow grows over an idle hero, then it swoops
    var hk = RH.hawk(w), h = w.hero;
    if (hk > 0 || h.dead === 'hawk') {
      var hx = A.sx(pos.x), hy = A.sy(pos.row);
      if (h.dead === 'hawk') {
        var k = M.min(1, h.deadT / 0.5), up = M.max(0, h.deadT - 0.5) * 700;
        A.hawk(g, hx, -120 + (hy - 40 + 120) * k - up, 90, t, 14);
      } else {
        g.globalAlpha = 0.25 * hk; g.fillStyle = '#1a1030'; g.beginPath(); g.ellipse(hx, hy + 14, 40 + 60 * hk, 14 + 18 * hk, 0, 0, M.PI * 2); g.fill(); g.globalAlpha = 1;
        A.hawk(g, hx + M.cos(t * 2) * 260 * (1 - hk), 70 + M.sin(t * 2) * 30, 50 + 30 * hk, t, 7);
      }
    }
    fx.draw(g);
    g.restore();
  }
  function drawHero(w, pos, sel, t) {
    var h = w.hero, x = A.sx(pos.x), y = A.sy(pos.row) + 14, lift = pos.z * 70;
    if (h.dead === 'water' || h.dead === 'edge') {
      if (h.deadT < 0.25) A.hero(g, sel, x, y + h.deadT * 120, 60, h.dir, 0, t, 'hit');
      return;
    }
    if (h.dead === 'hawk' && h.deadT > 0.5) { lift = (h.deadT - 0.5) * 700; }
    var squash = G.landT > 0 ? G.landT / 0.12 : 0;
    if (h.dead === 'car') { squash = 1; y += 4; }
    var spin = 0;
    if (h.dead === 'train') { lift = h.deadT * 900; x += (RH.row(w, h.row).dir || 1) * h.deadT * 1400; spin = h.deadT * 20; }
    A.shadow(g, x, y + 2, 26 - M.min(16, lift * 0.05));
    if (h.rocket > 0) { g.globalAlpha = 0.8; A.powerIcon(g, x, y - lift + 20, 26, 'rocket'); g.globalAlpha = 1; }
    if (spin) { g.save(); g.translate(x, y - lift - 30); g.rotate(spin); g.translate(-x, -(y - lift - 30)); }
    A.hero(g, sel, x, y - lift, h.dead === 'car' ? 66 : 60, h.dir, squash, t, h.dead ? 'hit' : null);
    if (spin) g.restore();
    if (h.shield) { g.globalAlpha = 0.35 + M.sin(t * 6) * 0.1; g.strokeStyle = '#3ec1ff'; g.lineWidth = 5; g.beginPath(); g.arc(x, y - lift - 30, 46, 0, M.PI * 2); g.stroke(); g.globalAlpha = 1; }
    if (h.magnet > 0) { g.globalAlpha = 0.25; g.strokeStyle = '#ff4d6d'; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 20, 70 + M.sin(t * 8) * 8, 0, M.PI * 2); g.stroke(); g.globalAlpha = 1; }
  }

  /* ------------------------------------------------------------ menus */
  function pause() {
    if (screen !== 'play' || !G.w || G.w.hero.dead) return;
    $('pScore').textContent = fmt(G.w.best);
    $('pMissions').innerHTML = missionsHTML(save.missions);
    setScreen('pause'); $('pMissions').scrollTop = 0; say('استراحة');
  }
  function resume() { if (screen !== 'pause') return; Kit.keys.reset(); setScreen('play'); }
  function toMenu() { closeRound(); G.w = null; setScreen('title'); }
  function cycle(d) {
    var owned = RH.CHARS.filter(function (c) { return save.owned.indexOf(c.id) >= 0; }), i = owned.findIndex(function (c) { return c.id === save.sel; });
    save.sel = owned[(i + d + owned.length) % owned.length].id;
    persist(); paintTitle(); if (J) J.select();
  }
  function openChars(f) {
    from = f || screen;
    var box = $('cGrid');
    box.innerHTML = RH.CHARS.map(function (c) {
      var own = save.owned.indexOf(c.id) >= 0, how = c.src === 'machine' ? '🎰 آلة الجوائز' : c.src === 'score' ? '🏆 اقفز ' + c.need + ' صفًّا' : c.src === 'splash' ? '💦 اسقط في الماء ' + c.need + ' مرات' : '';
      return '<button type="button" class="ch' + (save.sel === c.id ? ' on' : '') + (own ? '' : ' locked') + '" data-id="' + c.id + '"' + (own ? '' : ' aria-disabled="true"') + '><canvas width="192" height="192"></canvas>' + (own ? c.name : '؟؟؟') + (own ? '' : '<small>' + how + '</small>') + '</button>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('canvas'), function (cv, i) {
      var cg = cv.getContext('2d'), c = RH.CHARS[i];
      cg.scale(2, 2);
      if (save.owned.indexOf(c.id) < 0) { cg.globalAlpha = 0.9; cg.filter = 'brightness(0)'; }
      A.hero(cg, c.id, 48, 84, 62, 'down', 0, 0);
    });
    $('cCount').textContent = save.owned.length + '/' + RH.CHARS.length;
    setScreen('chars');
  }
  function back() { setScreen(from === 'over' ? 'over' : 'title'); }
  function openMachine(f) {
    from = f || screen;
    paintMachine(null);
    setScreen('machine');
  }
  function paintMachine(won) {
    $('mCoins').textContent = fmt(save.coins);
    var left = RH.machineLeft(save);
    $('mPull').disabled = !(save.coins >= RH.MACHINE_COST && left.length);
    $('mMsg').textContent = won ? '🎉 ' + won.name + ' انضمّ إليك!' : !left.length ? 'جمعت كل شخصيات الآلة! 🏆' : save.coins < RH.MACHINE_COST ? 'تحتاج ' + (RH.MACHINE_COST - save.coins) + ' عملة أخرى' : '';
    var cv = $('mCanvas'), cg = cv.getContext('2d');
    cg.clearRect(0, 0, cv.width, cv.height);
    // the machine: a glass dome of balls on a red stand
    cg.fillStyle = '#ff4d6d'; cg.beginPath(); cg.roundRect ? cg.roundRect(90, 170, 180, 120, 18) : cg.rect(90, 170, 180, 120); cg.fill();
    cg.fillStyle = '#ffd23f'; cg.beginPath(); cg.arc(180, 225, 26, 0, M.PI * 2); cg.fill();
    cg.fillStyle = '#cdeeff'; cg.beginPath(); cg.arc(180, 120, 95, M.PI, 0); cg.lineTo(275, 175); cg.lineTo(85, 175); cg.fill();
    var cols = ['#ff4d6d', '#3ec1ff', '#ffd23f', '#7ed957', '#b36bff', '#ff8c2e'];
    for (var i = 0; i < 12; i++) { cg.fillStyle = cols[i % 6]; cg.beginPath(); cg.arc(110 + (i % 6) * 28, 150 - M.floor(i / 6) * 30 - (i % 2) * 8, 13, 0, M.PI * 2); cg.fill(); }
    if (won) { cg.fillStyle = 'rgba(255,255,255,.85)'; cg.fillRect(0, 0, cv.width, cv.height); A.hero(cg, won.id, 180, 250, 170, 'down', 0, 0); }
  }
  function pull() {
    var c = RH.pull(save, rand);
    if (!c) { if (J) J.error(); paintMachine(null); return; }
    save.sel = c.id; save.seen[c.id] = 1;
    persist();
    if (J) { J.levelUp(); J.chime(3); }
    fx.burst(A.W / 2, A.H / 2, { count: 40, colors: ['#ffd23f', '#ff4d6d', '#3ec1ff'], speed: 400, life: 0.9, size: 8 });
    paintMachine(c);
    say('شخصية جديدة: ' + c.name);
  }
  function gift() {
    if (!giftReady()) return;
    var n = 20 + M.floor(M.random() * 21);
    save.coins += n; save.giftAt = Date.now(); persist();
    if (J) J.chime(3);
    $('tGift').hidden = true; $('oGift').hidden = true;
    $('oMachine').hidden = !(save.coins >= RH.MACHINE_COST && RH.machineLeft(save).length);
    paintTitle();
    say('هدية: ' + n + ' عملة');
    banner('🎁 +' + n + ' 🪙', 1.4); $('banner').hidden = screen !== 'play';
  }
  function on(id, fn) { $(id).addEventListener('click', function (e) { if (J) J.tap(); fn(e); if (e.detail > 0 && e.currentTarget.blur) e.currentTarget.blur(); }); }
  on('btnPlay', start);
  on('btnAgain', start);
  on('btnRestart', start);
  on('btnPause', pause);
  // Keep the browser's scroll keys available inside the two scrollable lists.
  ['pMissions', 'roundRecap'].forEach(function (id) {
    $(id).addEventListener('keydown', function (e) {
      if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End)$/.test(e.code)) e.stopPropagation();
    });
  });
  on('btnResume', resume);
  on('btnMenu', toMenu);
  on('oMenu', toMenu);
  on('btnChars', function () { openChars('title'); });
  on('oChars', function () { openChars('over'); });
  on('btnMachine', function () { openMachine('title'); });
  on('oMachine', function () { openMachine('over'); });
  on('cBack', back);
  on('mBack', back);
  on('mPull', pull);
  on('tGift', gift);
  on('oGift', gift);
  on('cPrev', function () { cycle(-1); });
  on('cNext', function () { cycle(1); });
  $('cGrid').addEventListener('click', function (e) {
    var b = e.target.closest('.ch'); if (!b) return;
    if (save.owned.indexOf(b.dataset.id) < 0) { if (J) J.error(); return; }
    save.sel = b.dataset.id; persist();
    if (J) J.select();
    openChars(from);
  });
  Kit.lifecycle({ pause: pause, reset: function () { G.heldT = {}; } });
  // leaving the page mid-run keeps the best so far
  window.addEventListener('pagehide', function () {
    if (G.open && G.w && G.w.best > save.best) { save.best = G.w.best; persist(); }
  });

  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  setScreen('title');
  window.__game = {
    get state() {
      var w = G.w, h = w ? w.hero : null;
      return {
        screen: screen, score: w ? w.best : 0, coins: w ? w.coins : 0, row: h ? h.row : 0, x: h ? +h.x.toFixed(2) : 0, t: w ? +w.t.toFixed(3) : 0,
        dead: h ? h.dead : null, hopping: !!(h && h.hop > 0), idle: w ? +w.idle.toFixed(2) : 0, hawk: w ? RH.hawk(w) : 0, combo: w ? w.combo : 0,
        shield: !!(h && h.shield), magnet: h ? +h.magnet.toFixed(2) : 0, rocket: !!(h && h.rocket > 0), lane: w ? RH.row(w, h.row).type : null,
        best: save.best, sel: save.sel, owned: save.owned.length, saveCoins: save.coins
      };
    },
    get frames() { return G.frames; },
    player: function () { var h = G.w ? G.w.hero : { row: 0, x: 0 }; return { row: h.row, x: h.x }; },
    get save() { return JSON.parse(JSON.stringify(save)); },
    world: function () { return G.w; },
    god: function (on) { G.god = on !== false; if (G.w) G.w.god = G.god; },
    start: start,
    // put a pickup on the row ahead of the hero, in its column
    place: function (kind, ahead) { var w = G.w, row = RH.row(w, w.hero.row + (ahead || 1)); row.type = 'grass'; row.items = []; row.block = {}; row.coins.push({ x: M.round(w.hero.x), kind: kind }); },
    // turn the row ahead into a lane of one kind (for tests)
    lane: function (type, ahead) {
      var w = G.w, n = w.hero.row + (ahead || 1), row = RH.row(w, n);
      row.type = type; row.block = {}; row.coins = []; row.items = []; row.pads = false;
      if (type === 'road') { row.dir = 1; row.speed = 2; row.items = [{ x0: 0, len: 1.1, kind: 'car', color: 0 }]; }
      if (type === 'river') { row.dir = 0; row.speed = 0; row.pads = true; }
      if (type === 'rail') { row.dir = 1; row.period = 99; row.offset = 0; row.trainLen = 8; row.speed = 26; }
      return row;
    },
    idle: function (s) { if (G.w) G.w.idle = s; },
    give: function (n) { save.coins += n; persist(); paintTitle(); }
  };
  Kit.ready();
})();

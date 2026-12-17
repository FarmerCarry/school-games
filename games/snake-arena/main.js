/* ساحة الثعابين — screens, steering by mouse or keys, boosting, the camera, the leaderboard and
 * mini map, toasts, sounds, skins and eyes unlocked by records, saves and play statistics around
 * the rules (engine.js) and the drawing (art.js). */
(function () {
  'use strict';
  var Kit = window.Kit, SA = window.SA, A = SA.art, J = Kit.juice;
  var W = A.W, H = A.H, PI = Math.PI;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = Kit.fmt;

  var canvas = $('cv');
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { drawn = false; } });
  var ctx = view.ctx;
  var pointer = Kit.pointer(view);
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('snake-arena');
  var saveUI = Kit.saveStatus({ retry: function () { persist(true); } });
  var stats = SA.loadStats(store.get('stats', null));
  var prefs = { skin: store.get('skin', 'lime'), eyes: store.get('eyes', 'round'), name: store.get('name', null) };
  if (typeof prefs.name !== 'string' || !prefs.name.trim() || prefs.name.length > 20) prefs.name = SA.PLAYER_NAMES[Math.floor(Math.random() * SA.PLAYER_NAMES.length)];
  var pending = false;
  function unlocked(item, st) { return SA.reqMet(item.req, st || stats); }
  if (!unlocked(skinOf(prefs.skin))) prefs.skin = 'lime';
  if (!unlocked(eyeOf(prefs.eyes))) prefs.eyes = 'round';
  function skinOf(id) { return SA.SKINS.filter(function (s) { return s.id === id; })[0] || SA.SKINS[0]; }
  function eyeOf(id) { return SA.EYES.filter(function (s) { return s.id === id; })[0] || SA.EYES[0]; }
  // stats merge with what another tab may have saved since, so no tab's records are lost
  function persist(statsToo) {
    if (statsToo) pending = true;
    var ok = true;
    if (pending) {
      var other = SA.loadStats(store.get('stats', null)), merged = {};
      for (var k in stats) merged[k] = k === 'bestRank' ? (stats[k] && other[k] ? Math.min(stats[k], other[k]) : stats[k] || other[k]) : Math.max(stats[k], other[k]);
      if (store.set('stats', merged) !== false) { stats = merged; pending = false; } else ok = false;
    }
    ok = store.set('skin', prefs.skin) !== false && ok;
    ok = store.set('eyes', prefs.eyes) !== false && ok;
    ok = store.set('name', prefs.name) !== false && ok;
    if (ok) saveUI.saved(); else saveUI.failed();
    return ok;
  }
  var dda = Kit.dda('snake-arena', { id: 'main', target: 0.6 });

  /* ------------------------------------------------------------ state */
  var G = { state: 'title', w: null, demo: null, run: null, dyingT: 0, overT: 0, lastStart: -1e9, kb: false, turn: 0, boardT: 0, toastT: 0, coachT: 0, stepped: 0 };
  var drawn = false;

  function setState(st) {
    G.state = st;
    $('title').hidden = st !== 'title';
    $('skins').hidden = st !== 'skins';
    $('pause').hidden = st !== 'paused';
    $('over').hidden = st !== 'over';
    $('hud').hidden = !(st === 'play' || st === 'paused' || st === 'dying');
    $('btnPause').hidden = st !== 'play';
    document.body.dataset.state = st;
    drawn = false;
    if (st === 'title') paintTitle();
    if (st === 'skins') paintSkins();
    if (st === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function say(t) { $('live').textContent = t; }
  function count(n, one, two, few, many) { return n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + many; }
  function reqText(req) {
    if (!req) return '';
    var v = req[1];
    switch (req[0]) {
      case 'bestLen': return 'اجعل طولك \u2066' + fmt(v) + '\u2069';
      case 'totalKills': return 'فرقع ' + count(v, 'ثعبانًا', 'ثعبانين', 'ثعابين', 'ثعبانًا') + ' (بالمجموع)';
      case 'bestKills': return 'فرقع ' + count(v, 'ثعبانًا', 'ثعبانين', 'ثعابين', 'ثعبانًا') + ' في جولة واحدة';
      case 'games': return 'العب ' + count(v, 'جولة', 'جولتين', 'جولات', 'جولة');
      case 'totalFood': return 'كُل \u2066' + fmt(v) + '\u2069 حبة (بالمجموع)';
      case 'bestTime': return 'اصمد ' + count(Math.round(v / 60), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة') + ' في جولة';
      case 'bestRank': return 'كن الأول في لوحة المتصدرين';
      case 'powerups': return 'اجمع ' + count(v, 'قوة خارقة', 'قوتين خارقتين', 'قوى خارقة', 'قوة خارقة') + ' (بالمجموع)';
      case 'top1Time': return 'ابقَ في المركز الأول ' + count(v, 'ثانية', 'ثانيتين', 'ثوانٍ', 'ثانية');
    }
    return '';
  }

  /* ------------------------------------------------------------ title and skins */
  function unlockedCount(st) { return SA.SKINS.filter(function (s) { return unlocked(s, st); }).length; }
  function paintTitle() {
    $('tName').textContent = prefs.name;
    $('tBest').textContent = fmt(stats.bestLen);
    $('tKills').textContent = fmt(stats.totalKills);
    $('tUnl').textContent = unlockedCount() + '/' + SA.SKINS.length;
    $('skinDot').hidden = !(store.get('seen', 0) < unlockedCount() + SA.EYES.filter(function (e) { return unlocked(e); }).length);
  }
  var prevT = 0;
  function paintSkins() {
    $('sCount').textContent = unlockedCount() + '/' + SA.SKINS.length;
    function grid(list, cur, kind) {
      return list.map(function (s) {
        var lock = !unlocked(s);
        var sw = kind === 'skin' ? '<i class="sw" style="background:linear-gradient(90deg,' + s.colors.concat(s.colors[0]).join(',') + ')"></i>' : '';
        return '<button type="button" class="sk' + (s.id === cur ? ' on' : '') + (lock ? ' locked' : '') + '" data-k="' + kind + '" data-id="' + s.id + '" title="' + (lock ? reqText(s.req) : s.name) + '">' + sw + s.name + '</button>';
      }).join('');
    }
    $('skinGrid').innerHTML = grid(SA.SKINS, prefs.skin, 'skin');
    $('eyeGrid').innerHTML = grid(SA.EYES, prefs.eyes, 'eyes');
    $('sReq').textContent = 'اضغط على شكل مقفل لترى كيف تفتحه.';
    store.set('seen', unlockedCount() + SA.EYES.filter(function (e) { return unlocked(e); }).length);
  }
  function pickSkin(e) {
    var b = e.target.closest('.sk');
    if (!b) return;
    var list = b.dataset.k === 'skin' ? SA.SKINS : SA.EYES, it = list.filter(function (s) { return s.id === b.dataset.id; })[0];
    if (!unlocked(it)) {
      $('sReq').textContent = '🔒 «' + it.name + '»: ' + reqText(it.req) + ' (\u2066' + Math.round(SA.reqProgress(it.req, stats) * 100) + '%\u2069)';
      if (J) J.error();
      return;
    }
    if (b.dataset.k === 'skin') prefs.skin = it.id; else prefs.eyes = it.id;
    if (J) J.select();
    persist(false);
    paintSkins(); $('sReq').textContent = '✔ «' + it.name + '»';
  }

  /* ------------------------------------------------------------ runs */
  function start() {
    if (performance.now() - G.lastStart < 250) return; // a double click starts once
    G.lastStart = performance.now();
    endRun('quit');
    G.w = SA.world(1 + Math.floor(Math.random() * 1e9), { dial: dda.level });
    var p = SA.spawnPlayer(G.w, prefs.name, prefs.skin, prefs.eyes);
    G.run = { t: 0, kills: 0, food: 0, powerups: 0, peak: p.mass, bestRank: 0, top1: 0, deathLen: 0, peakLen: p.mass, done: { kills: 0, food: 0, powerups: 0 }, open: true, announced: {}, bestAtStart: stats.bestLen };
    G.dyingT = 0; fx.clear(); G.aim = false; lastPX = null;
    A.cam.x = p.x; A.cam.y = p.y; A.cam.zoom = 1;
    Kit.stats.round('endless');
    Kit.track.tier(dda.tier);
    if (stats.games < 2) { Kit.stats.tutorial('start'); G.coachT = 6; } else G.coachT = 0;
    Kit.keys.reset();
    setState('play');
    paintBoard(true);
    say('ابدأ! كُل الحبوب لتكبر');
  }
  // closes the open run: 'end' after a crash, 'quit' when left early
  function endRun(how) {
    var r = G.run;
    if (!r || !r.open) return false;
    r.open = false;
    if (how === 'end') Kit.stats.end('end', Math.floor(r.deathLen));
    else Kit.stats.end('quit');
    if (how === 'end') dda.result(Math.min(1, r.t / 60));
    // a run counts as a game once it lasted a few seconds or ended in a crash
    if (how === 'end' || r.t >= 5) {
      var before = stats;
      stats = SA.merge(stats, r, r.done);
      stats.games++;
      r.done = { kills: r.kills, food: Math.floor(r.food), powerups: r.powerups };
      if (before.games < 3 && stats.games > 2) Kit.stats.tutorial('done');
      persist(true);
      return true;
    }
    return false;
  }
  // a page leaving mid-run (or frozen in the back-forward cache) keeps the progress so far
  function checkpoint() {
    var r = G.run;
    if (!r || !r.open || r.t < 1) return;
    stats = SA.merge(stats, r, r.done);
    r.done = { kills: r.kills, food: Math.floor(r.food), powerups: r.powerups };
    persist(true);
  }
  window.addEventListener('pagehide', checkpoint);
  document.addEventListener('visibilitychange', function () { if (document.hidden) checkpoint(); });

  function died(e) {
    var r = G.run, p = G.w.player;
    r.deathLen = Math.floor(e.mass);
    G.dyingT = 0;
    setState('dying');
    fx.burst(A.sx(e.x), A.sy(e.y), { count: 40, colors: skinOf(prefs.skin).colors, speed: 520, life: 0.9, size: 10, gravity: 0 });
    shake.add(10);
    if (J) J.fail();
    var newBest = Math.floor(r.peak) > r.bestAtStart && stats.games > 0;
    var unlocks = SA.SKINS.concat(SA.EYES).filter(function (s) { return !unlocked(s) && SA.reqMet(s.req, SA.merge(stats, r, r.done)); });
    endRun('end');
    $('oTitle').textContent = newBest ? 'رقم قياسي! 🏆' : 'فرقعت!';
    $('oWhy').textContent = e.why === 'border' ? 'اصطدمت بالجدار' : e.killer ? 'اصطدمت بـ«' + e.killer.name + '»' : '';
    $('oNew').hidden = !newBest;
    $('oLen').textContent = fmt(Math.floor(r.peak));
    $('oKills').textContent = r.kills;
    $('oRank').textContent = r.bestRank ? '#' + r.bestRank : '-';
    $('oTime').textContent = Math.floor(r.t / 60) + ':' + ('0' + Math.floor(r.t % 60)).slice(-2);
    $('oBest').textContent = fmt(stats.bestLen);
    $('oUnlock').hidden = !unlocks.length;
    $('oUnlock').textContent = unlocks.length ? '🎨 فتحت: ' + unlocks.map(function (s) { return s.name; }).join('، ') : '';
    var next = SA.SKINS.filter(function (s) { return !unlocked(s); })[0];
    $('oNext').textContent = next ? 'التالي «' + next.name + '»: ' + reqText(next.req) : 'فتحت كل الأشكال! 👑';
    G.newBest = newBest;
    say('فرقعت. طولك ' + Math.floor(r.peak));
  }

  /* ------------------------------------------------------------ input */
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var c = e.code;
    if (G.state === 'title' && (c === 'Space' || c === 'Enter')) { e.preventDefault(); start(); }
    else if (G.state === 'paused' && (c === 'KeyP' || c === 'Escape' || c === 'Enter' || c === 'Space')) { e.preventDefault(); resume(); }
    else if (G.state === 'paused' && c === 'KeyR') restart();
    else if (G.state === 'over' && G.overT > 0.5 && (c === 'Space' || c === 'Enter' || c === 'KeyR')) { e.preventDefault(); start(); }
    else if (G.state === 'skins' && c === 'Escape') setState('title');
    if (/^(Arrow(Left|Right)|Key[AD])$/.test(c)) G.kb = true;
  });
  // the mouse steers once it has moved (or pressed) during this run; arrow keys take over until it moves again
  var lastPX = null, lastPY = null;
  function input() {
    var turn = 0;
    if (Kit.keys.anyDown(['ArrowLeft', 'KeyA'])) turn -= 1;
    if (Kit.keys.anyDown(['ArrowRight', 'KeyD'])) turn += 1;
    if (lastPX === null) { lastPX = pointer.x; lastPY = pointer.y; }
    if (pointer.x !== lastPX || pointer.y !== lastPY || pointer.down) { if (!turn) { G.kb = false; G.aim = true; } lastPX = pointer.x; lastPY = pointer.y; }
    var p = G.w.player, boost = Kit.keys.anyDown(['Space', 'ArrowUp', 'KeyW', 'ShiftLeft', 'ShiftRight']) || pointer.down;
    G.turn = turn;
    if (G.kb || turn || !G.aim) return { turn: turn, boost: boost, want: p.ang };
    return { want: Math.atan2(pointer.y - A.sy(p.y), pointer.x - A.sx(p.x)), boost: boost };
  }

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    shake.update(dt); fx.update(dt);
    G.stepped++;
    if (G.state === 'play') updatePlay(dt);
    else if (G.state === 'dying') {
      G.dyingT += dt;
      SA.step(G.w, dt, null); G.w.ev.length = 0;
      if (G.dyingT > 1.2) { G.overT = 0; setState('over'); if (G.newBest && J) J.levelUp(); }
    } else if (G.state === 'over') G.overT += dt;
    else if (G.state === 'title' || G.state === 'skins') updateDemo(dt);
    if (G.toastT > 0 && (G.toastT -= dt) <= 0) $('toast').hidden = true;
    Kit.keys.endFrame(); pointer.endFrame();
  }
  function updatePlay(dt) {
    if (Kit.keys.anyPressed(['KeyP', 'Escape'])) { pause(); return; }
    if (Kit.keys.pressed('KeyR')) { restart(); return; }
    var w = G.w, p = w.player, r = G.run, inp = input();
    if (inp.boost || inp.turn) Kit.stats.act();
    SA.step(w, dt, inp);
    r.t += dt; r.food = p.food; r.peak = Math.max(r.peak, p.peak); r.peakLen = Math.floor(r.peak);
    var rank = SA.rankOf(w, p);
    if (p.alive) { r.bestRank = r.bestRank ? Math.min(r.bestRank, rank) : rank; if (rank === 1) r.top1 += dt; }
    for (var i = 0; i < w.ev.length; i++) handle(w.ev[i]);
    w.ev.length = 0;
    if (G.state !== 'play') return;
    camera(dt, p);
    if (G.coachT > 0) { G.coachT -= dt; $('coach').hidden = G.coachT <= 0; } else $('coach').hidden = true;
    // a newly reached look is announced once, during the run
    SA.SKINS.forEach(function (s) {
      if (!r.announced[s.id] && !unlocked(s) && SA.reqMet(s.req, SA.merge(stats, r, r.done))) { r.announced[s.id] = 1; toast('🎨 شكل جديد: ' + s.name); }
    });
    paintHud();
  }
  function camera(dt, p) {
    var zoom = Math.max(0.42, Math.min(1, 1.12 - p.r / 45));
    var k = Math.min(1, dt * 6);
    A.cam.x += (p.x - A.cam.x) * k; A.cam.y += (p.y - A.cam.y) * k;
    A.cam.zoom += (zoom - A.cam.zoom) * Math.min(1, dt * 1.5);
  }
  function handle(e) {
    var r = G.run, p = G.w.player;
    switch (e.type) {
      case 'eat': if (J && G.stepped % 3 === 0) J.coin(Math.min(7, Math.floor(p.mass / 60))); break;
      case 'power':
        r.powerups++; toast(e.name); if (J) J.levelUp();
        fx.burst(A.sx(p.x), A.sy(p.y), { count: 18, color: '#ffffff', speed: 260, life: 0.5, size: 6, gravity: 0 });
        break;
      case 'shield': toast('🛡️ الفقاعة أنقذتك!'); if (J) J.impact(0.6); shake.add(5); break;
      case 'rush': toast('✨ حبات ذهبية! اتبع السهم'); if (J) J.chime(3); break;
      case 'die':
        if (e.player) { died(e); return; }
        if (e.byPlayer) {
          r.kills++;
          toast('💥 فرقعت «' + e.snake.name + '»!');
          if (J) J.streak(r.kills);
          shake.add(5);
          fx.burst(A.sx(e.x), A.sy(e.y), { count: 30, colors: skinOf(e.snake.skin).colors, speed: 420, life: 0.7, size: 8, gravity: 0 });
        } else if (Math.abs(e.x - p.x) < 700 && Math.abs(e.y - p.y) < 420) {
          fx.burst(A.sx(e.x), A.sy(e.y), { count: 14, colors: skinOf(e.snake.skin).colors, speed: 260, life: 0.5, size: 6, gravity: 0 });
          if (J) J.pop();
        }
        break;
    }
  }
  function toast(t) { var el = $('toast'); el.textContent = t; el.hidden = false; G.toastT = 2.2; say(t); }

  var cache = {};
  function setT(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
  function paintHud() {
    var w = G.w, p = w.player;
    setT('hLen', fmt(Math.floor(p.mass)));
    setT('hKills', String(G.run.kills));
    setT('hRank', '#' + SA.rankOf(w, p));
    var pw = '';
    SA.POWERS.forEach(function (P) { var v = p.pw[P.id]; if (v > 0) pw += '<span style="--c:' + P.color + '">' + ['🧲', '✨', '⚡', '🛡️'][SA.POWERS.indexOf(P)] + ' ' + Math.ceil(v) + '</span>'; });
    if (cache.pw !== pw) { cache.pw = pw; $('powers').innerHTML = pw; }
    if ((G.boardT -= 1 / 60) <= 0) paintBoard(false);
  }
  function paintBoard() {
    G.boardT = 0.5;
    var w = G.w, top = SA.top(w, 5), html = '', me = false;
    top.forEach(function (s) { if (s === w.player) me = true; html += '<li' + (s === w.player ? ' class="you"' : '') + '><span>' + esc(s.name) + '</span><b dir="ltr">' + fmt(Math.floor(s.mass)) + '</b></li>'; });
    if (!me && w.player.alive) html += '<li class="you gap"><span>' + esc(w.player.name) + ' (#' + SA.rankOf(w, w.player) + ')</span><b dir="ltr">' + fmt(Math.floor(w.player.mass)) + '</b></li>';
    if (cache.board !== html) { cache.board = html; $('board').innerHTML = html; }
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function updateDemo(dt) {
    if (!G.demo) { G.demo = SA.world(11, { dial: 0.3 }); G.demoCam = G.demo.snakes[0]; }
    SA.step(G.demo, dt, null); G.demo.ev.length = 0;
    var s = G.demoCam;
    if (!s.alive) s = G.demoCam = SA.top(G.demo, 3)[2] || G.demo.snakes[0];
    A.cam.x += (s.x - A.cam.x) * Math.min(1, dt * 2); A.cam.y += (s.y - A.cam.y) * Math.min(1, dt * 2); A.cam.zoom = 0.8;
    if (G.state === 'skins') drawPreview(dt);
  }
  function drawPreview(dt) {
    prevT += dt;
    var c = $('sPrev').getContext('2d');
    c.clearRect(0, 0, 420, 110);
    A.preview(c, prefs.skin, prefs.eyes, 420, 110, prevT);
  }

  function render() {
    if ((G.state === 'paused' || G.state === 'over') && drawn) return;
    drawn = true;
    var w = G.state === 'title' || G.state === 'skins' ? G.demo : G.w;
    if (!w) return;
    var g = ctx, t = w.t;
    g.save();
    if (shake.x || shake.y) g.translate(shake.x, shake.y);
    A.floor(g, w, t);
    A.food(g, w, t);
    var lead = SA.top(w, 1)[0];
    for (var i = w.snakes.length - 1; i >= 0; i--) {
      var s = w.snakes[i];
      if (!s.alive) continue;
      A.snake(g, s, t, { name: s.bot && s.mass > 25 ? true : false, crown: s === lead && s.mass > 60 });
    }
    fx.draw(g);
    g.restore();
    if (w !== G.demo) {
      if (w.rush) A.arrow(g, w.rush.x, w.rush.y, '#ffd700', '✨');
      A.minimap(g, w, 86, H - 86, 70);
    }
  }

  /* ------------------------------------------------------------ pause and buttons */
  function pause() { if (G.state === 'play') { setState('paused'); $('pLen').textContent = fmt(Math.floor(G.w.player.mass)); $('pBest').textContent = fmt(Math.max(stats.bestLen, Math.floor(G.run.peak))); say('استراحة'); } }
  function resume() { if (G.state === 'paused') { Kit.keys.reset(); pointer.reset(); setState('play'); } }
  function restart() { Kit.keys.reset(); G.lastStart = -1e9; start(); }
  function toMenu() { endRun('quit'); setState('title'); }
  Kit.lifecycle({ pause: pause, reset: function () { pointer.reset(); } });

  function on(id, fn) { $(id).addEventListener('click', function (e) { if (J) J.tap(); fn(); if (e.detail > 0 && e.currentTarget.blur) e.currentTarget.blur(); }); }
  on('btnPlay', start);
  on('btnAgain', start);
  on('btnRestart', restart);
  on('btnResume', resume);
  on('btnMenu', toMenu);
  on('btnOMenu', toMenu);
  on('btnPause', pause);
  on('btnSkins', function () { setState('skins'); });
  on('btnOSkins', function () { setState('skins'); });
  on('btnSkinsDone', function () { setState('title'); });
  on('btnDice', function () {
    var n = prefs.name;
    while (n === prefs.name) n = SA.PLAYER_NAMES[Math.floor(Math.random() * SA.PLAYER_NAMES.length)];
    prefs.name = n; $('tName').textContent = n; persist(false);
  });
  $('skinGrid').addEventListener('click', pickSkin);
  $('eyeGrid').addEventListener('click', pickSkin);

  /* ------------------------------------------------------------ boot */
  Kit.loop(update, render, { paused: function () { return G.state === 'paused' || G.state === 'over'; } });
  setState('title');
  window.__game = {
    get state() { return G.state; },
    get player() {
      var p = G.w && G.w.player;
      if (!p) return { alive: false, len: 0, x: 0, y: 0, kills: 0, rank: 0, boosting: false };
      return { alive: p.alive, len: Math.floor(p.mass), x: Math.round(p.x), y: Math.round(p.y), r: p.r, kills: G.run ? G.run.kills : 0, rank: SA.rankOf(G.w, p), boosting: p.boosting, ang: p.ang, want: p.want };
    },
    get stats() { return JSON.parse(JSON.stringify(stats)); },
    get prefs() { return JSON.parse(JSON.stringify(prefs)); },
    get run() { return G.run ? { t: G.run.t, kills: G.run.kills, peakLen: Math.floor(G.run.peak), deathLen: G.run.deathLen, open: G.run.open } : null; },
    get kb() { return G.kb; },
    info: function () { var w = G.w || G.demo; return { state: G.state, snakes: w.snakes.filter(function (s) { return s.alive; }).length, food: w.food.length, time: +(G.run ? G.run.t : 0).toFixed(2), zoom: +A.cam.zoom.toFixed(2) }; },
    setMass: function (m) { var p = G.w && G.w.player; if (p && p.alive) { SA.grow(p, m - p.mass); G.run.peak = Math.max(G.run.peak, p.peak); } },
    god: function (sec) { if (G.w) G.w.player.protect = sec == null ? 9999 : sec; },
    killPlayer: function () { var p = G.w && G.w.player; if (p && p.alive) { p.protect = 0; p.pw.shield = 0; SA.kill(G.w, p, null, 'border'); } },
    teleport: function (x, y, ang) { var p = G.w.player; p.x = x; p.y = y; if (ang != null) p.ang = p.want = ang; },
    trapBot: function () {
      var w = G.w, p = w.player, b = w.snakes.filter(function (s) { return s.bot; })[0];
      if (!p.alive) return false;
      var i = Math.max(0, p.xs.length - 12), x = p.xs[i], y = p.ys[i], nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
      b.alive = false; b.xs.length = 0; b.ys.length = 0;
      b.alive = true; b.x = x + nx * 60; b.y = y + ny * 60; b.ang = b.want = Math.atan2(-ny, -nx); b.mass = b.peak = 10; b.r = SA.radius(10); b.protect = 0; b.brainT = 99; b.pw = {};
      for (var k = 8; k >= 0; k--) { b.xs.push(b.x - Math.cos(b.ang) * k * SA.C.SP); b.ys.push(b.y - Math.sin(b.ang) * k * SA.C.SP); }
      return true;
    },
    power: function (i) { var P = SA.POWERS[i || 0]; G.w.player.pw[P.id] = P.dur; },
    unlockAll: function () { stats = SA.loadStats({ bestLen: 99999, totalKills: 999, bestKills: 99, games: 99, bestTime: 9999, totalFood: 99999, bestRank: 1, powerups: 99, top1Time: 999 }); store.set('stats', stats); paintTitle(); },
    resetSave: function () { stats = SA.loadStats(null); store.set('stats', stats); paintTitle(); },
    world: function () { return G.w; }
  };
  Kit.ready();
})();

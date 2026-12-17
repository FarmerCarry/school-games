/* ركلة البطولة — screens, aiming, the power meter, steering, the camera, sound, saves and
 * statistics around the pure rules (engine.js) and the drawing (art.js). Kit.dda sets the
 * green zone, the keeper and the wind at every stage start. */
(function () {
  'use strict';
  var Kit = window.Kit, FK = window.FK, A = FK.art, J = Kit.juice;
  var W = A.W, H = A.H, PER = FK.PER;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }

  var canvas = $('game');
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 5 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('free-kick');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var raw = store.get('save', null), old = raw ? null : store.get('save_v1', null);
  // stars from the old game carry over, so nobody has to unlock the stadiums again
  var save = FK.loadSave(raw || (old && typeof old === 'object' ? { stars: old.stars, coach: !!old.tutDone } : null));
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('free-kick', { id: 'main', start: 0.3, target: 0.7 });

  /* ------------------------------------------------------------ stage notes */
  var NOTES = {
    0: 'صوّب ثم اضغط مطوّلًا واترك عند الأخضر',
    1: 'حائط! ارفع الكرة فوقه أو لفّها حوله 🍌',
    3: 'حلقة في الوسط فوق الحارس 🎯',
    5: 'حلقات منخفضة: صوّب أسفل المرمى لكرة أرضية',
    6: 'الريح تدفع الكرة 💨 صوّب عكسها قليلًا',
    9: 'الحائط يقفز! سدّد كرة أرضية من تحته',
    12: 'الحلقات تتحرك! انتظر اللحظة المناسبة'
  };
  var TEAM = '#1dd1a1', DUO_SHIRTS = ['#ff5d5d', '#3da9ff'];

  /* ------------------------------------------------------------ state */
  var screen = 'title', mode = 'cup', idx = 0, game = null, demo = null, roundOpen = false, settled = null, cardT = 0, resultIn = 0;
  var actions = 0, clock = 0, coach = 0, coachKicks = 0, popups = [], tip = null, banner = null, duo = null;
  var pointer = { x: W / 2, y: 300, down: false, kickX: null }, keySteer = false;

  function shortId(i) { return (Math.floor(i / PER) + 1) + '-' + (i % PER + 1); }
  function stadiumName(i) { return FK.STADIUMS[Math.floor(i / PER)].name; }
  function nextLevel() {
    if (fresh) return 0;
    var open = FK.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }

  /* ------------------------------------------------------------ a world: rules + camera + looks */
  function makeWorld(def, dial, seed, si) {
    var st = FK.create(def, dial, seed);
    var w = { st: st, si: si, cam: null, base: null, trail: [], rot: 0, bulge: { x: 0, y: 1, k: 0 }, cheer: 0, swing: 0, windup: 0, post: 0, hitMan: -1, hitT: 0, flash: 0 };
    cut(w);
    return w;
  }
  function cut(w) {
    w.base = A.camFor(w.st.spot);
    w.cam = { x: w.base.x, y: w.base.y, z: w.base.z, f: w.base.f, hx: w.base.hx, hy: w.base.hy };
    w.trail.length = 0; w.swing = 0; w.windup = 0; w.hitMan = -1; w.bulge.k = 0;
  }
  // Steps the rules and the looks; returns the rule events for the caller.
  function stepWorld(w, dt) {
    var st = w.st, b = st.ball, cam = w.cam;
    FK.step(st, dt);
    var evs = st.ev.slice();
    st.ev.length = 0;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'next') cut(w);
      else if (e.type === 'outcome') {
        if (e.kind === 'goal') { w.bulge.x = e.x; w.bulge.y = e.y; w.bulge.k = 1; w.cheer = 2.4; }
        if (e.kind === 'post') w.post = 1;
        if (e.kind === 'wall') {
          var men = FK.wallMen(st), best = -1, bd = 9;
          for (var m = 0; m < men.length; m++) if (Math.abs(men[m] - e.x) < bd) { bd = Math.abs(men[m] - e.x); best = m; }
          w.hitMan = best; w.hitT = 0.6;
        }
      }
    }
    // the camera follows the ball in flight
    var tz = w.base.z, tx = w.base.x;
    if (st.phase === 'fly' || st.phase === 'done') {
      var dist = -st.spot.z;
      tz = Math.min(b.z - 5.5, w.base.z + dist * 0.5);
      tx = w.base.x + (b.x - w.base.x) * 0.45;
    }
    var k = Math.min(1, dt * 2.6);
    cam.z += (tz - cam.z) * k; cam.x += (tx - cam.x) * k;
    // looks
    if (st.phase === 'charge') w.windup = Math.min(1, w.windup + dt * 4);
    if (st.phase === 'fly' || st.phase === 'done') { w.swing = Math.min(1, w.swing + dt * 7); w.windup = Math.max(0, w.windup - dt * 8); }
    if (b.live) {
      w.rot += Math.hypot(b.vx, b.vz) * dt * 0.6 + b.spin * dt * 8;
      var p = A.P(cam, b.x, b.y, b.z);
      if (p && st.phase === 'fly') { w.trail.push({ x: b.x, y: b.y, z: b.z }); if (w.trail.length > 12) w.trail.shift(); }
      else if (w.trail.length) w.trail.shift();
    }
    w.bulge.k = Math.max(0, w.bulge.k - dt * 1.2);
    w.cheer = Math.max(0, w.cheer - dt);
    w.post = Math.max(0, w.post - dt * 2.5);
    w.hitT = Math.max(0, w.hitT - dt);
    return evs;
  }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', balls: 'scrBalls', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = s !== 'play';
    document.body.dataset.screen = s;
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'balls') paintBalls();
    if (s === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    var n = nextLevel();
    $('playLabel').textContent = 'المرحلة ' + LTR(shortId(n)) + ' · ' + stadiumName(n);
    $('titleStars').textContent = FK.totalStars(save) + '⭐';
    var seen = store.get('ballsSeen', 0), tot = FK.totalStars(save);
    $('ballsNew').hidden = !FK.BALLS.some(function (b) { return b.need > seen && b.need <= tot; });
  }
  function paintMap() {
    var open = FK.unlocked(save), html = '';
    $('mapStars').textContent = FK.totalStars(save) + '⭐';
    for (var s = 0; s < FK.STADIUMS.length; s++) {
      var S = FK.STADIUMS[s];
      html += '<div class="world"><h3><i style="background:' + S.shirt + '"></i>' + S.name + '</h3><div class="lv">';
      for (var j = 0; j < PER; j++) {
        var i = s * PER + j, n = save.stars[i];
        html += '<button type="button" class="lvl' + (i === idx && mode === 'cup' ? ' cur' : '') + '" data-level="' + i + '"' + (i > open ? ' disabled' : '') + '>' +
          '<span dir="ltr">' + (i > open ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('worlds').innerHTML = html;
  }
  var BALL_NAMES = { classic: 'الكلاسيكية', sun: 'الشمس', galaxy: 'المجرّة', fire: 'النار', rainbow: 'قوس قزح' };
  function paintBalls() {
    var tot = FK.totalStars(save), html = '';
    store.set('ballsSeen', tot);
    $('ballsStars').textContent = tot + '⭐';
    FK.BALLS.forEach(function (b) {
      var open = tot >= b.need, look = A.ballLook(b.id);
      var bg = b.id === 'rainbow' ? 'conic-gradient(#ff5d5d,#ffd23f,#5fd35a,#3da9ff,#a66cf0,#ff5d5d)' : 'radial-gradient(circle at 35% 35%, ' + look[0] + ' 0 45%, ' + look[1] + ' 46% 60%, ' + look[0] + ' 61%)';
      html += '<button type="button" class="ball' + (save.ball === b.id ? ' on' : '') + '" data-ball="' + b.id + '"' + (open ? '' : ' disabled') + '>' +
        '<i style="background:' + bg + '"></i><span>' + BALL_NAMES[b.id] + '</span><small>' + (open ? (save.ball === b.id ? '✓' : 'اختر') : '🔒 ' + LTR(b.need + '⭐')) + '</small></button>';
    });
    $('balls').innerHTML = html;
  }

  /* ------------------------------------------------------------ a stage */
  function start(i, m) {
    closeRound();
    mode = m || 'cup';
    if (mode === 'cup') idx = Kit.clamp(i, 0, FK.COUNT - 1);
    var def = mode === 'duo' ? FK.DUO : FK.STAGES[idx];
    game = makeWorld(def, mode === 'duo' ? 0.35 : dda.level, 1 + Math.floor(Math.random() * 1e9), mode === 'duo' ? 2 : Math.floor(idx / PER));
    duo = mode === 'duo' ? { goals: [0, 0], marks: [[], []] } : null;
    actions = 0; settled = null; popups = []; tip = null; fx.clear();
    pointer.down = false; pointer.kickX = null; keySteer = false;
    coach = mode === 'cup' && !save.coach && idx === 0 ? 1 : 0; coachKicks = 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round(mode === 'duo' ? 'duo' : 'w' + (Math.floor(idx / PER) + 1) + '-' + (idx % PER + 1));
    if (mode === 'cup') Kit.track.tier(dda.tier);
    Kit.keys.reset();
    setScreen('play');
    if (mode === 'duo') turnBanner();
    else banner = { text: 'المرحلة ' + LTR(shortId(idx)) + ' · سجّل ' + LTR(game.st.def.need) + ' من ' + LTR(FK.KICKS) + ' ⚽', sub: NOTES[idx] || '', t: 2.6 };
    say(banner.text);
    if (J) J.select();
  }
  function turnBanner() {
    var p = game.st.kick % 2;
    banner = { text: 'دور اللاعب ' + LTR(p + 1) + ' ⚽', sub: 'أعطِ الفأرة لصديقك', t: 1.6, color: DUO_SHIRTS[p] };
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    var st = game.st;
    if (mode === 'duo') {
      var a = duo.goals[0], b = duo.goals[1];
      Kit.stats.end(a === b ? 'draw' : 'end');
      if (a !== b) save.duoWins[a > b ? 0 : 1]++;
      settled = { duo: true, a: a, b: b };
      persist();
      return;
    }
    Kit.stats.end(e.won ? 'win' : 'lose', st.points);
    dda.result(e.won ? (e.stars === 3 ? 1 : e.stars === 2 ? 0.8 : 0.6) : st.goals >= st.def.need - 1 ? 0.35 : 0.1);
    settled = { won: e.won, stars: e.stars, goals: st.goals, rings: st.targets, points: st.points, news: e.won ? FK.record(save, idx, e.stars) : null };
    if (e.won) fresh = false;
    if (coach) endCoach();
    persist();
  }
  function endCoach() { if (!coach) return; coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled, i, stars = $('resStars').children;
    $('resNext').hidden = true;
    if (r.duo) {
      $('resTitle').textContent = r.a === r.b ? 'تعادل! 🤝' : 'فاز اللاعب ' + LTR(r.a > r.b ? 1 : 2) + '! 🏆';
      $('resSub').textContent = 'مواجهة لاعبَين';
      $('resStars').hidden = true;
      $('resGoalsLabel').textContent = 'اللاعب 1'; $('resGoals').textContent = String(r.a);
      $('resRingsLabel').textContent = 'اللاعب 2'; $('resRings').textContent = String(r.b);
      $('resPointsChip').hidden = true;
      $('resNews').hidden = true;
      $('resAgain').textContent = '↻ مواجهة جديدة';
    } else {
      $('resTitle').textContent = !r.won ? 'قريب! حاول مرة أخرى 💪' : r.stars === 3 ? 'نجم البطولة! 🏆' : r.stars === 2 ? 'رائع! ⚽' : 'فزت! 🎉';
      $('resSub').textContent = stadiumName(idx) + ' · ' + LTR(shortId(idx));
      $('resStars').hidden = false;
      for (i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
      $('resGoalsLabel').textContent = 'أهداف'; $('resGoals').textContent = r.goals + '/' + FK.KICKS;
      $('resRingsLabel').textContent = 'حلقات'; $('resRings').textContent = String(r.rings);
      $('resPointsChip').hidden = false; $('resPoints').textContent = String(r.points);
      var news = '';
      if (!r.won) news = 'تحتاج ' + LTR(game.st.def.need) + ' أهداف للفوز';
      else if (r.news.ball) news = 'كرة جديدة: ' + BALL_NAMES[r.news.ball] + '! ⚽';
      else if (r.news.opened >= 0 && r.news.opened % PER === 0) news = 'ملعب جديد: ' + stadiumName(r.news.opened) + '!';
      else if (r.stars < 3) { var th = FK.thresholds(game.st.def)[r.stars]; news = 'النجمة التالية: ' + LTR(th) + ' نقاط (الحلقة = نقطة إضافية)'; }
      $('resNews').hidden = !news;
      $('resNews').textContent = news;
      $('resNext').hidden = !r.won || idx >= FK.COUNT - 1;
      $('resAgain').textContent = r.won ? '↻ مرة أخرى' : '↻ حاول مجددًا';
    }
    cardT = 0;
    setScreen('result');
    if (J && !r.duo) for (var s = 1; s <= r.stars; s++) J.star(s);
  }

  /* ------------------------------------------------------------ pause */
  function cancelCharge() {
    if (game && game.st.phase === 'charge') { game.st.phase = 'aim'; game.st.charging = false; game.st.power = 0; }
    pointer.down = false;
  }
  function pause() { if (screen === 'play') { Kit.keys.reset(); cancelCharge(); setScreen('pause'); } }
  function resume() { if (screen === 'pause') setScreen('play'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); cancelCharge(); } });

  /* ------------------------------------------------------------ input */
  function canAim() { return screen === 'play' && game && (game.st.phase === 'aim' || game.st.phase === 'charge'); }
  function aimAt(x, y) {
    var g = A.onGoal(game.cam, x, y);
    FK.setAim(game.st, g.x, g.y);
  }
  function press() {
    if (!canAim() || game.st.phase !== 'aim') return false;
    if (FK.charge(game.st, true)) { actions++; return true; }
    return false;
  }
  function release(x) {
    if (screen !== 'play' || !game || game.st.phase !== 'charge') return;
    FK.charge(game.st, false);
    pointer.kickX = x == null ? null : x;
    handle(stepWorld(game, 0));
  }
  function isShoot(c) { return c === 'Space' || c === 'Enter' || c === 'NumpadEnter'; }
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (c === 'Escape' && (screen === 'map' || screen === 'balls')) setScreen('title');
      else if (c === 'Escape' && screen === 'result') setScreen(mode === 'duo' ? 'title' : 'map');
      return;
    }
    if (screen === 'play') {
      // (no preventDefault here: Kit.keys ignores a prevented key, and Kit stops the scrolling)
      if (e.repeat) return;
      if (isShoot(c)) { if (press()) pointer.kickX = null; }
      else if (c === 'KeyR') start(idx, mode);
      return;
    }
    if (e.repeat) return;
    if (screen === 'title' && isShoot(c)) { e.preventDefault(); start(nextLevel(), 'cup'); }
    else if (screen === 'pause' && isShoot(c)) { e.preventDefault(); resume(); }
    else if (screen === 'result' && cardT > 0.6) {
      if (c === 'KeyR') start(idx, mode);
      else if ((c === 'Enter' || c === 'NumpadEnter') && !$('resNext').hidden) { e.preventDefault(); start(idx + 1, 'cup'); }
    }
  });
  document.addEventListener('keyup', function (e) {
    if (isShoot(e.code) && screen === 'play') release(null);
  });
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || screen !== 'play' || !game) return;
    var p = view.toLogical(e.clientX, e.clientY);
    pointer.x = p.x; pointer.y = p.y;
    if (game.st.phase === 'aim') {
      aimAt(p.x, p.y);
      if (press()) { pointer.down = true; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } }
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    var p = view.toLogical(e.clientX, e.clientY);
    pointer.x = p.x; pointer.y = p.y;
    if (canAim()) aimAt(p.x, p.y);
  });
  window.addEventListener('pointerup', function (e) {
    if (!pointer.down) return;
    pointer.down = false;
    var p = view.toLogical(e.clientX, e.clientY);
    release(p.x);
  });

  $('btnPlay').addEventListener('click', function () { start(nextLevel(), 'cup'); });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setScreen('map'); });
  $('btnDuo').addEventListener('click', function () { start(0, 'duo'); });
  $('btnBalls').addEventListener('click', function () { if (J) J.tap(); setScreen('balls'); });
  $('mapBack').addEventListener('click', function () { setScreen('title'); });
  $('ballsBack').addEventListener('click', function () { setScreen('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { start(idx, mode); });
  $('btnHome').addEventListener('click', function () { closeRound(); setScreen(mode === 'duo' ? 'title' : 'map'); });
  $('resAgain').addEventListener('click', function () { start(idx, mode); });
  $('resNext').addEventListener('click', function () { start(idx + 1, 'cup'); });
  $('resMap').addEventListener('click', function () { setScreen(mode === 'duo' ? 'title' : 'map'); });
  $('worlds').addEventListener('click', function (e) {
    var b = e.target.closest('[data-level]');
    if (b && !b.disabled) start(Number(b.dataset.level), 'cup');
  });
  $('balls').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ball]');
    if (!b || b.disabled) return;
    save.ball = b.dataset.ball; persist();
    if (J) J.pop(0.6);
    paintBalls();
  });

  /* ------------------------------------------------------------ rule events → juice */
  var SAY = {
    goal: 'هدف! ⚽', save: 'صدّها الحارس! 🧤', wall: 'ارتدّت من الحائط! 🧱', post: 'القائم! 😱',
    over: 'فوق العارضة!', wide: 'خارج المرمى!', short: 'ضعيفة! 🐢'
  };
  function tipFor(e, st) {
    var p = st.lastPower, lo = p < FK.SWEET - st.zone, hi = p > FK.SWEET + st.zone;
    if (e.kind === 'save') return 'صوّب بعيدًا عن الحارس، أو لفّ الكرة وهي في الهواء 🍌';
    if (e.kind === 'wall') return lo ? 'قوة قليلة! اترك عند الأخضر' : st.def.jump ? 'الحائط يقفز: صوّب أسفل المرمى لكرة أرضية' : 'صوّب أعلى فوق الحائط، أو لفّ الكرة حوله 🍌';
    if (e.kind === 'over') return hi ? 'قوة كبيرة! اترك عند الأخضر' : 'صوّب أخفض قليلًا';
    if (e.kind === 'short') return 'قوة أكثر! اترك عند الأخضر';
    if (e.kind === 'wide') return 'صوّب داخل المرمى، أو لفّ الكرة نحو الداخل';
    if (e.kind === 'post') return 'قريبة جدًا! صوّب أبعد قليلًا عن القائم';
    return '';
  }
  function popup(x, y, text, color, size) {
    popups.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 34, life: 1.3 });
    if (popups.length > 5) popups.shift();
  }
  function say(text) { $('live').textContent = text; }
  function handle(evs) {
    var st = game.st;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'kick') {
        tip = null;
        if (J) J.whoosh();
        if (coach) coachKicks++;
      } else if (e.type === 'outcome') {
        var goal = e.kind === 'goal', p = A.P(game.cam, e.x, e.y, e.z || 0) || { x: W / 2, y: 260 };
        if (goal) {
          Kit.track.hit();
          var big = e.target >= 0 ? 'هدف + حلقة!' : e.streak >= 3 ? LTR(e.streak) + ' أهداف متتالية! 🔥' : e.streak === 2 ? 'هدفان متتاليان! 🔥' : 'هدف!';
          popup(W / 2, 200, big, '#fff27a', 64);
          fx.burst(p.x, p.y, { count: 70, colors: ['#ffd23f', '#ff5d9e', '#5fd35a', '#3da9ff', '#ffffff'], speed: 520, gravity: 380, life: 1.4, size: 8 });
          if (e.target >= 0) { popup(p.x, p.y - 40, LTR('+1'), '#ffd23f', 44); fx.burst(p.x, p.y, { count: 30, colors: ['#ffd23f', '#fff27a'], speed: 300, gravity: 0, life: 0.7 }); if (J) J.coin(st.targets); }
          shake.add(6);
          if (J) J.chime(Math.min(5, e.streak));
          if (coach && coachKicks >= 1) endCoach();
        } else {
          Kit.track.miss();
          popup(W / 2, 200, SAY[e.kind], e.kind === 'save' ? '#c6f432' : '#ffffff', 52);
          tip = { text: tipFor(e, st), t: 4 };
          if (e.kind === 'wall' || e.kind === 'post' || e.kind === 'save') { shake.add(e.kind === 'post' ? 7 : 4); if (J) J.impact(); }
          else if (J) J.error();
          if (e.kind === 'wall') fx.burst(p.x, p.y, { count: 14, colors: ['#ffffff', '#d6d9e6'], speed: 180, gravity: 300, life: 0.5 });
          if (coach && coachKicks >= 2) endCoach();
        }
        if (duo) { var who = st.kick % 2; duo.marks[who].push(goal); if (goal) duo.goals[who]++; }
        say(goal ? 'هدف' : SAY[e.kind]);
      } else if (e.type === 'next') {
        if (duo) turnBanner();
        pointer.kickX = null;
      } else if (e.type === 'over') {
        if (e.won || duo) { if (J) J.levelUp(); } else if (J) J.fail();
        settle(e);
        resultIn = 0.5;
      }
    }
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    cardT += dt; // game time on the result card: a held key cannot skip it, however slow the PC
    clock += dt;
    if (screen === 'title' || screen === 'map' || screen === 'balls') { stepDemo(dt); return; }
    if (screen !== 'play' || !game) return;
    var st = game.st;
    if (settled) { Kit.stats.busy(); resultIn -= dt; if (resultIn <= 0) { showResult(); return; } }
    // keyboard aim and steering
    var lr = (Kit.keys.anyDown(['ArrowRight', 'KeyD']) ? 1 : 0) - (Kit.keys.anyDown(['ArrowLeft', 'KeyA']) ? 1 : 0);
    var ud = (Kit.keys.anyDown(['ArrowUp', 'KeyW']) ? 1 : 0) - (Kit.keys.anyDown(['ArrowDown', 'KeyS']) ? 1 : 0);
    if (st.phase === 'aim' || st.phase === 'charge') {
      if (lr || ud) FK.setAim(st, st.aim.x + lr * 3.2 * dt, st.aim.y + ud * 1.8 * dt);
    } else if (st.phase === 'fly') {
      Kit.stats.busy();
      var spin = 0;
      if (lr) { spin = lr; keySteer = true; }
      else if (pointer.kickX != null) spin = Kit.clamp((pointer.x - pointer.kickX) / 150, -1, 1);
      FK.setSpin(st, spin);
    } else if (st.phase === 'done') Kit.stats.busy();
    handle(stepWorld(game, dt));
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    if (tip && st.phase !== 'done') { tip.t -= dt; if (tip.t <= 0) tip = null; }
    for (var i = popups.length - 1; i >= 0; i--) { popups[i].life -= dt; popups[i].y -= 24 * dt; if (popups[i].life <= 0) popups.splice(i, 1); }
    fx.update(dt);
    shake.update(dt);
    Kit.keys.endFrame();
  }

  // The title shows a few free kicks by themselves.
  function stepDemo(dt) {
    if (!demo) { demo = makeWorld(FK.STAGES[4], 0.1, 1 + Math.floor(Math.random() * 1e6), 1); demo.wait = 1; demo.aim = null; }
    var d = demo, st = d.st;
    if (st.over) { demo = null; return; }
    if (st.phase === 'aim') {
      d.wait -= dt;
      if (!d.aim) { var side = Math.random() < 0.5 ? -1 : 1; d.aim = Math.random() < 0.5 ? { x: side * 4.4, y: 1.7, spin: -side } : { x: side * 2.9, y: 2.15, spin: 0 }; }
      FK.setAim(st, st.aim.x + (d.aim.x - st.aim.x) * Math.min(1, dt * 3), st.aim.y + (d.aim.y - st.aim.y) * Math.min(1, dt * 3));
      if (d.wait <= 0) { FK.charge(st, true); d.wait = 0.55; }
    } else if (st.phase === 'charge') {
      d.wait -= dt;
      if (d.wait <= 0 || Math.abs(st.power - FK.SWEET) < 0.02) FK.kick(st, FK.SWEET);
    } else if (st.phase === 'fly') FK.setSpin(st, st.ball.t > 0.25 ? d.aim.spin : 0);
    var evs = stepWorld(d, dt);
    for (var i = 0; i < evs.length; i++) if (evs[i].type === 'next') { d.wait = 1.1; d.aim = null; }
    fx.update(dt);
  }

  /* ------------------------------------------------------------ drawing */
  function ballId() { return save.ball; }
  function drawWorld(c, w, opts) {
    var st = w.st, cam = w.cam, b = st.ball, t = clock;
    A.scene(c, cam, w.si, t, w.cheer > 0 ? Math.min(1, w.cheer) : 0, st.wind);
    A.netBack(c, cam, w.bulge);
    var items = [];
    // the ball and its shadow
    items.push({ z: b.z, draw: function () {
      var g = A.P(cam, b.x, 0, b.z), p = A.P(cam, b.x, b.y, b.z);
      if (!p) return;
      var r = Math.max(4, FK.R * 1.4 * p.s);
      if (g) { c.fillStyle = '#00000033'; c.beginPath(); c.ellipse(g.x, g.y, r * 1.1, r * 0.35, 0, 0, Math.PI * 2); c.fill(); }
      for (var i = 0; i < w.trail.length; i++) {
        var q = A.P(cam, w.trail[i].x, w.trail[i].y, w.trail[i].z);
        if (!q) continue;
        c.globalAlpha = (i + 1) / w.trail.length * 0.35;
        c.fillStyle = st.streak >= 2 ? '#ff9f1c' : A.trailColor(opts.ball);
        c.beginPath(); c.arc(q.x, q.y, Math.max(2, FK.R * 1.4 * q.s * (0.4 + 0.6 * i / w.trail.length)), 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
      A.ball(c, p.x, p.y, r, w.rot, opts.ball, t);
    } });
    items.push({ z: 0, draw: function () {
      for (var i = 0; i < st.tx.length; i++) if (!st.tx[i].hit) A.ring(c, cam, st.tx[i], t, false);
      A.frame(c, cam, w.post ? Math.sin(t * 60) * 0.04 * w.post : 0);
    } });
    items.push({ z: FK.KEEPER_Z, draw: function () { A.keeper(c, cam, st.keeperX, st.phase === 'aim' || st.phase === 'charge' ? 0 : st.keeperDive, t, st.phase !== 'fly'); } });
    if (st.wall.n) items.push({ z: st.wall.z, draw: function () {
      var men = FK.wallMen(st), crouch = st.phase === 'charge' && st.def.jump ? 1 : 0;
      for (var i = 0; i < men.length; i++) A.defender(c, cam, men[i], st.wall.z, st.wallJump, crouch, FK.STADIUMS[w.si].shirt, i, t, i === w.hitMan && w.hitT > 0);
    } });
    items.push({ z: st.spot.z - 0.75 + w.swing * 0.5, draw: function () { A.kicker(c, cam, st.spot.x, st.spot.z, opts.shirt, w.windup, w.swing, opts.num); } });
    items.sort(function (a, b2) { return b2.z - a.z; });
    for (var i = 0; i < items.length; i++) items[i].draw();
    if (opts.aim && (st.phase === 'aim' || st.phase === 'charge')) {
      A.guide(c, cam, FK.guide(st, st.phase === 'charge' ? st.power : FK.SWEET, 12, 0.55), st.phase === 'charge' && !FK.inZone(st, st.power) ? '#ff8a8a' : '#ffffff');
      A.reticle(c, cam, st.aim.x, st.aim.y, t, FK.ground(st) ? '#7dffb2' : '#ffffff');
    }
  }
  function render() {
    var c = ctx;
    if (screen === 'title' || screen === 'map' || screen === 'balls' || !game) {
      if (!demo) stepDemo(0);
      drawWorld(c, demo, { ball: ballId(), shirt: TEAM, num: '10', aim: true });
      fx.draw(c);
      return;
    }
    var st = game.st;
    c.save();
    c.translate(shake.x, shake.y);
    drawWorld(c, game, { ball: ballId(), shirt: duo ? DUO_SHIRTS[st.kick % 2] : TEAM, num: duo ? String(st.kick % 2 + 1) : '10', aim: true });
    c.restore();
    fx.draw(c);
    c.globalAlpha = 1;
    drawHud(c, st);
    drawPopups(c);
  }
  function pill(c, x, y, text, bg, fg, size, align) {
    c.font = '700 ' + (size || 22) + 'px Fredoka, sans-serif';
    var w = c.measureText(text).width + 30, h = (size || 22) + 18, x0 = align === 'right' ? x - w : align === 'left' ? x : x - w / 2;
    c.fillStyle = bg; c.beginPath(); c.roundRect(x0, y - h / 2, w, h, h / 2); c.fill();
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x0 + w / 2, y + 1);
    return w;
  }
  function drawHud(c, st) {
    c.save();
    // where and which kick
    var title = duo ? 'مواجهة لاعبَين' : stadiumName(idx) + ' · ' + LTR(shortId(idx));
    pill(c, W - 96, 34, title, '#1c1a3acc', '#ffffff', 22, 'right');
    var kicks = FK.kicks(st.def), rows = duo ? 2 : 1;
    c.fillStyle = '#1c1a3acc'; c.beginPath(); c.roundRect(duo ? W - 470 : W - 300, 62, duo ? 390 : 212, rows * 40, 20); c.fill();
    for (var r = 0; r < rows; r++) {
      var per = duo ? kicks / 2 : kicks, y = 82 + r * 40;
      if (duo) { c.fillStyle = DUO_SHIRTS[r]; c.font = '700 20px Fredoka, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText('اللاعب ' + LTR(r + 1) + ' · ' + LTR(duo.goals[r]), W - 96, y); }
      for (var k = 0; k < per; k++) {
        var x = (duo ? W - 260 : W - 112) - k * 38, done = duo ? duo.marks[r][k] : st.log[k], now = duo ? (st.kick % 2 === r && Math.floor(st.kick / 2) === k) : k === st.kick && !st.over;
        c.fillStyle = done === undefined ? '#ffffff55' : (done === true || done === 'goal') ? '#5fd35a' : '#ff5d5d';
        c.strokeStyle = now ? '#ffd23f' : '#1c1a3a'; c.lineWidth = now ? 4 : 3;
        c.beginPath(); c.arc(x, y, 14, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = '#fff'; c.font = '700 16px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        if (done !== undefined) c.fillText(done === true || done === 'goal' ? '⚽' : '✖', x, y + 1);
      }
    }
    // points and the stars they give
    if (!duo) {
      var th = FK.thresholds(st.def), top = Math.max(th[2], st.points), bx = W / 2 - 150, bw = 300, by = 26;
      c.fillStyle = '#1c1a3acc'; c.beginPath(); c.roundRect(bx - 12, by - 8, bw + 24, 54, 18); c.fill();
      c.fillStyle = '#ffffff33'; c.beginPath(); c.roundRect(bx, by + 18, bw, 14, 7); c.fill();
      var f = Math.min(1, st.points / top);
      if (f > 0) { c.fillStyle = st.goals >= st.def.need ? '#ffd23f' : '#5fd35a'; c.beginPath(); c.roundRect(bx + bw - bw * f, by + 18, bw * f, 14, 7); c.fill(); }
      for (var s = 0; s < 3; s++) {
        var sx = bx + bw - bw * th[s] / top, got = st.points >= th[s] && st.goals >= st.def.need;
        c.font = '700 24px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#1c1a3a'; c.fillText('★', sx + 1, by + 26); c.fillStyle = got ? '#ffd23f' : '#cfd3e6'; c.fillText('★', sx, by + 24);
      }
      c.fillStyle = '#ffffff'; c.font = '700 17px Fredoka, sans-serif'; c.textAlign = 'center';
      c.fillText('أهداف ' + LTR(st.goals) + (st.goals >= st.def.need ? ' ✓' : ' (تحتاج ' + LTR(st.def.need) + ')') + '   ·   نقاط ' + LTR(st.points), W / 2, by + 3);
    }
    // the wind
    if (st.wind) {
      var wx = 150, wy = 40, dir = st.wind > 0 ? 1 : -1, len = 18 + Math.abs(st.wind) * 9;
      c.fillStyle = '#1c1a3acc'; c.beginPath(); c.roundRect(84, 14, 140, 52, 18); c.fill();
      c.strokeStyle = '#9fe3ff'; c.fillStyle = '#9fe3ff'; c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(wx - dir * len / 2 - 22, wy); c.lineTo(wx + dir * len / 2 - 22, wy); c.stroke();
      c.beginPath(); c.moveTo(wx + dir * (len / 2 + 8) - 22, wy); c.lineTo(wx + dir * (len / 2 - 6) - 22, wy - 10); c.lineTo(wx + dir * (len / 2 - 6) - 22, wy + 10); c.closePath(); c.fill();
      c.fillStyle = '#fff'; c.font = '700 20px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('💨' + LTR(Math.abs(st.wind).toFixed(1)), 192, wy + 1);
    }
    // the power meter
    var mx = W - 92, my = 380, mh = 250, mw = 42, charging = st.phase === 'charge', canKick = st.phase === 'aim' || charging;
    if (canKick) {
      c.globalAlpha = charging ? 1 : 0.8;
      c.fillStyle = '#1c1a3acc'; c.beginPath(); c.roundRect(mx - 16, my - 44, mw + 32, mh + 86, 22); c.fill();
      var g = c.createLinearGradient(0, my, 0, my + mh);
      g.addColorStop(0, '#ff5d5d'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#9fb4ff');
      c.fillStyle = g; c.beginPath(); c.roundRect(mx, my, mw, mh, 12); c.fill();
      var z0 = my + mh * (1 - (FK.SWEET + st.zone)), z1 = my + mh * (1 - (FK.SWEET - st.zone));
      c.fillStyle = '#3fe27a'; c.fillRect(mx, z0, mw, z1 - z0);
      c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.strokeRect(mx + 1.5, z0, mw - 3, z1 - z0);
      c.strokeStyle = '#1c1a3a'; c.lineWidth = 4; c.beginPath(); c.roundRect(mx, my, mw, mh, 12); c.stroke();
      c.fillStyle = '#fff'; c.font = '700 17px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('قوة', mx + mw / 2, my - 22);
      if (charging) {
        var py = my + mh * (1 - st.power), good = FK.inZone(st, st.power);
        c.fillStyle = good ? '#ffffff' : '#1c1a3a'; c.strokeStyle = '#1c1a3a'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(mx - 14, py - 11); c.lineTo(mx + 2, py); c.lineTo(mx - 14, py + 11); c.closePath(); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(mx + mw + 14, py - 11); c.lineTo(mx + mw - 2, py); c.lineTo(mx + mw + 14, py + 11); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#1c1a3a'; c.fillRect(mx, py - 2, mw, 4);
        c.fillStyle = good ? '#3fe27a' : '#ffffff'; c.font = '700 18px Fredoka, sans-serif';
        c.fillText(good ? 'اترك!' : 'استمر…', mx + mw / 2, my + mh + 24);
      } else {
        c.fillStyle = '#fff'; c.font = '700 15px Fredoka, sans-serif';
        c.fillText('اضغط مطوّلًا', mx + mw / 2, my + mh + 24);
      }
      c.globalAlpha = 1;
    }
    // the steering in flight
    if (st.phase === 'fly') {
      var sp = st.ball.spin, cx = W / 2, cy = H - 52;
      c.fillStyle = '#1c1a3acc'; c.beginPath(); c.roundRect(cx - 190, cy - 30, 380, 60, 30); c.fill();
      c.fillStyle = '#ffffff33'; c.beginPath(); c.roundRect(cx - 120, cy - 7, 240, 14, 7); c.fill();
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(cx + sp * 120, cy, 13, 0, Math.PI * 2); c.fill();
      c.font = '700 26px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = sp < -0.1 ? '#ffd23f' : '#ffffff'; c.fillText('⟵', cx - 155, cy);
      c.fillStyle = sp > 0.1 ? '#ffd23f' : '#ffffff'; c.fillText('⟶', cx + 155, cy);
      c.fillText('🍌', cx, cy - 46);
    }
    // a tip after a miss, the coach, or the stage banner
    var line = null;
    if (coach && st.phase === 'fly') line = 'حرّك الفأرة يمينًا ويسارًا (أو ← →) لتلفّ الكرة! 🍌';
    else if (coach && (st.phase === 'aim' || st.phase === 'charge')) line = st.phase === 'charge' ? 'اترك عندما يصل السهم إلى الأخضر ✅' : 'حرّك الفأرة لتصوّب 🎯 ثم اضغط مطوّلًا على الزر';
    else if (tip && tip.text && (st.phase === 'aim' || st.phase === 'done')) line = '💡 ' + tip.text;
    if (line && !banner) pill(c, W / 2, st.phase === 'fly' ? H - 122 : 150, line, '#ffffffee', '#1c1a3a', 24);
    if (banner) {
      c.globalAlpha = Math.min(1, banner.t * 2);
      pill(c, W / 2, 150, banner.text, banner.color || '#ffd23f', '#1c1a3a', 34);
      if (banner.sub) pill(c, W / 2, 206, banner.sub, '#1c1a3acc', '#ffffff', 22);
      c.globalAlpha = 1;
    }
    c.restore();
  }
  function drawPopups(c) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i], pop = Math.min(1, (1.3 - p.life) * 6);
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = '700 ' + Math.round(p.size * (0.7 + 0.3 * pop)) + 'px Fredoka, sans-serif';
      c.lineWidth = 8; c.strokeStyle = '#1c1a3a'; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  window.__game = {
    get state() {
      var st = game ? game.st : null, b = st ? st.ball : null;
      return {
        screen: screen, mode: mode, level: idx, id: mode === 'duo' ? 'duo' : 'w' + shortId(idx),
        time: st ? Math.round(st.t * 1000) / 1000 : 0, actions: actions, phase: st ? st.phase : '',
        aimX: st ? r2(st.aim.x) : 0, aimY: st ? r2(st.aim.y) : 0, power: st ? r2(st.power) : 0, zone: st ? r2(st.zone) : 0,
        charging: !!(st && st.charging), shots: st ? st.shots : 0, kick: st ? st.kick : 0, goals: st ? st.goals : 0,
        score: st ? st.points : 0, rings: st ? st.targets : 0, need: st ? st.def.need : 0, wind: st ? st.wind : 0,
        ball: b ? { x: r2(b.x), y: r2(b.y), z: r2(b.z), spin: r2(b.spin) } : null, keeper: st ? r2(st.keeperX) : 0,
        outcome: st && st.outcome ? st.outcome.kind : '', over: !!(st && st.over), stars: settled && !settled.duo ? settled.stars : 0,
        duo: duo ? duo.goals.slice() : null, coach: coach, tier: dda.tier, ballSkin: save.ball
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    world: function () { return game; },
    // the screen point of a spot on the goal (for tests that aim with the mouse)
    goalPoint: function (x, y) { var p = A.P(game.cam, x, y, 0); return p ? { x: p.x, y: p.y } : null; }
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();

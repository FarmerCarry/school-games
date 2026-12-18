/* ركلة البطولة — screens, input, sound, the frame loop and the statistics around the pure
 * rules (engine.js) and the drawing (art.js). Kit.dda sets the green zone, the meter speed
 * and the keepers; Sudden Death has a dial of its own. */
(function () {
  'use strict';
  var Kit = window.Kit, FK = window.FK, A = FK.art, J = Kit.juice;
  var W = 1280, H = 720, PER = FK.PER;
  var $ = function (id) { return document.getElementById(id); };
  var LTR = function (s) { return '\u2066' + s + '\u2069'; };
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { pic = null; } });
  var fx = Kit.particles(), shake = Kit.shake({ decay: 3 });
  Kit.muteButton();

  var store = Kit.store('free-kick');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var raw = store.get('save', null), old = raw ? null : store.get('save_v1', null);
  // stars from the first game carry over, so nobody has to open the stadiums again
  var save = FK.loadSave(raw || (old && typeof old === 'object' ? { stars: old.stars, coach: !!old.tutDone } : null));
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('free-kick', { id: 'main', start: 0.3, target: 0.6 });
  var ddaSudden = Kit.dda('free-kick', { id: 'sudden', start: 0.3, target: 0.6 });

  /* ------------------------------------------------------------ state */
  var screen = 'title', mode = 'cup', idx = 0, st = null, cam = null, pic = null, picFor = null, roundOpen = false;
  var actions = 0, coach = 0, settled = null, resultIn = 0, cardT = 0, banner = null, popups = [], trail = [];
  var keyAim = { x: 0, y: 0 }, kickT = 9, wallA = 1, wallPic = null, netK = 0, flash = 0, live = $('live'), demo = null, tipShown = {};

  function shortId(i) { return (Math.floor(i / PER) + 1) + '-' + (i % PER + 1); }
  function stadiumName(i) { return FK.stadiumOf(i).name; }
  function nextStage() {
    if (fresh) return 0;
    var open = FK.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }
  function say(text) { live.textContent = text; }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', balls: 'scrBalls', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    cardT = 0;
    document.body.dataset.screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = s !== 'play';
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'balls') paintBalls();
    if (s === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    var n = nextStage();
    $('playLabel').textContent = 'المرحلة ' + LTR(shortId(n)) + ' · ' + stadiumName(n);
    $('titleStars').textContent = FK.totalStars(save) + '⭐';
    $('ballsNew').hidden = !newBall();
    var open = FK.suddenOpen(save);
    $('btnSudden').disabled = !open;
    $('suddenLabel').textContent = open ? (save.sudden ? 'أفضل ' + LTR(save.sudden) : 'جديد!') : '🔒 بعد ' + LTR('1-1');
  }
  function newBall() {
    var t = FK.totalStars(save), seen = store.get('ballsSeen', 0);
    return FK.BALLS.some(function (b) { return b.need > seen && b.need <= t; });
  }
  function paintMap() {
    var open = FK.unlocked(save), html = '';
    $('mapStars').textContent = FK.totalStars(save) + '⭐';
    for (var w = 0; w < FK.STADIUMS.length; w++) {
      var S = FK.STADIUMS[w];
      html += '<div class="world"><h3><i style="background:' + S.kit + '"></i>' + S.name + ' <small>' + S.keeperName + '</small></h3><div class="lv">';
      for (var j = 0; j < PER; j++) {
        var i = w * PER + j, n = save.stars[i], lock = i > open;
        html += '<button type="button" class="lvl' + (i === idx ? ' cur' : '') + '" data-stage="' + i + '"' + (lock ? ' disabled' : '') +
          ' aria-label="' + (lock ? 'مقفلة' : 'المرحلة ' + shortId(i)) + '"><span dir="ltr">' + (lock ? '🔒' : shortId(i)) + '</span><small dir="ltr">' +
          (lock ? '' : '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('worlds').innerHTML = html;
  }
  var BALL_NAMES = { classic: 'الكلاسيكية', sun: 'الشمس', galaxy: 'المجرّة', fire: 'النار', rainbow: 'قوس قزح' };
  function paintBalls() {
    var t = FK.totalStars(save), html = '';
    store.set('ballsSeen', t);
    $('ballsStars').textContent = t + '⭐';
    FK.BALLS.forEach(function (b) {
      var open = t >= b.need, col = A.ballSkin(b.id);
      var bg = col[0] === 'rainbow' ? 'conic-gradient(#ff5e5e,#ffe14d,#5dffb0,#59d8ff,#c59bff,#ff5e5e)' : 'radial-gradient(circle at 50% 50%,' + col[1] + ' 0 22%,' + col[0] + ' 24%)';
      html += '<button type="button" class="ball' + (save.ball === b.id ? ' on' : '') + '" data-ball="' + b.id + '"' + (open ? '' : ' disabled') + '><i style="background:' + bg + '"></i><span>' +
        BALL_NAMES[b.id] + '</span><small>' + (open ? (save.ball === b.id ? '✓ معك' : 'اختر') : '🔒 ' + LTR(b.need + '⭐')) + '</small></button>';
    });
    $('balls').innerHTML = html;
  }

  /* ------------------------------------------------------------ a round */
  var NOTES = ['', '', '', 'هذا الحارس يخمّن! انظر إلى أين يميل وسدّد إلى الجهة الأخرى ↔', '', '', 'الريح تدفع الكرة: انظر إلى الراية وصوّب عكسها 💨', '', '',
    'الحائط يقفز! سدّد كرة أرضية تحته ⬇', '', '', 'الحلقات تتحرّك: انتظر اللحظة المناسبة 💫', '', ''];
  function begin(m, i) {
    closeRound();
    mode = m;
    idx = m === 'cup' ? Kit.clamp(i, 0, FK.COUNT - 1) : idx;
    var seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    if (m === 'sudden') st = FK.createEndless(ddaSudden.level, seed);
    else if (m === 'duo') st = FK.create(JSON.parse(JSON.stringify(FK.DUO)), 0.3, seed, { stadium: FK.STADIUMS[1] });
    else st = FK.create(FK.STAGES[idx], dda.level, seed, { stadium: FK.stadiumOf(idx) });
    actions = 0; settled = null; resultIn = 0; popups.length = 0; trail.length = 0; fx.clear(); kickT = 9; netK = 0; flash = 0;
    newKick();
    coach = m === 'cup' && !save.coach && idx === 0 ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round(m === 'duo' ? 'duo' : m === 'sudden' ? 'sudden' : 'w' + shortId(idx));
    Kit.track.tier(m === 'sudden' ? ddaSudden.tier : dda.tier);
    if (m === 'cup') banner = { text: 'المرحلة ' + LTR(shortId(idx)) + ' · سجّل ' + LTR(st.def.need) + ' من ' + LTR(FK.KICKS) + ' ⚽', sub: NOTES[idx] || '', t: 2.6 };
    else if (m === 'sudden') banner = { text: 'ركلات بلا توقف! ⚡', sub: 'معك 3 كرات، والأهداف المتتالية تضاعف النقاط', t: 2.4 };
    else banner = { text: 'اللاعب 1 ضد اللاعب 2', sub: 'خمس ركلات لكل لاعب، بالتناوب', t: 2.4 };
    Kit.keys.reset();
    setScreen('play');
    if (J) J.select();
    say(banner.text);
  }
  function newKick() {
    cam = A.camera(st.spot);
    pic = null;
    keyAim.x = 0; keyAim.y = 0;
    trail.length = 0;
    st.number = mode === 'duo' ? (st.kick % 2 ? '2' : '1') : '10';
    st.mode2 = mode === 'duo' && st.kick % 2 === 1;
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    if (mode === 'duo') {
      var a = st.duo[0], b = st.duo[1];
      if (a !== b) save.duoWins[a > b ? 0 : 1]++;
      Kit.stats.end('end', Math.max(a, b));
      settled = { duo: true, a: a, b: b };
    } else if (mode === 'sudden') {
      Kit.stats.end('end', st.points);
      ddaSudden.result(Kit.clamp(st.goals / 10, 0, 1));
      settled = { sudden: true, points: st.points, goals: st.goals, streak: st.bestStreak, best: FK.recordSudden(save, st.points) };
    } else {
      var stars = FK.stars(st);
      Kit.stats.end(e.won ? 'win' : 'lose', st.points);
      dda.result(st.goals / FK.KICKS);
      settled = { stars: stars, won: e.won, goals: st.goals, rings: st.rings, corners: st.corners, points: st.points, news: FK.record(save, idx, stars, st.points) };
    }
    fresh = false;
    persist();
    resultIn = 1.2;
  }
  function endCoach() { if (!coach) return; coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled, news = [];
    $('resStars').hidden = !!(r.duo || r.sudden);
    $('resPointsChip').hidden = !!r.duo;
    if (r.duo) {
      $('resTitle').textContent = r.a === r.b ? 'تعادل! 🤝' : 'فاز اللاعب ' + LTR(r.a > r.b ? 1 : 2) + '! 🏆';
      $('resSub').textContent = 'مواجهة لاعبَين · الانتصارات ' + LTR(save.duoWins[0] + ' - ' + save.duoWins[1]);
      $('resGoalsLabel').textContent = 'اللاعب 1'; $('resGoals').textContent = r.a;
      $('resRingsLabel').textContent = 'اللاعب 2'; $('resRings').textContent = r.b;
    } else if (r.sudden) {
      $('resTitle').textContent = r.best ? 'رقم جديد! 🏆' : 'انتهت الكرات! ⚽';
      $('resSub').textContent = 'ركلات بلا توقف · الأفضل ' + LTR(save.sudden);
      $('resGoalsLabel').textContent = 'أهداف'; $('resGoals').textContent = r.goals;
      $('resRingsLabel').textContent = 'أطول سلسلة'; $('resRings').textContent = r.streak;
      $('resPoints').textContent = r.points;
    } else {
      $('resTitle').textContent = !r.won ? 'كدت تفعلها! 💪' : r.stars === 3 ? 'بطل الركلات! 🏆' : 'فزت بالمرحلة! ⚽';
      $('resSub').textContent = stadiumName(idx) + ' · ' + LTR(shortId(idx)) + (r.won ? '' : ' · تحتاج ' + LTR(st.def.need) + ' أهداف');
      var stars = $('resStars').children;
      for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
      $('resGoalsLabel').textContent = 'أهداف'; $('resGoals').textContent = r.goals + '/' + FK.KICKS;
      $('resRingsLabel').textContent = 'حلقات وزوايا'; $('resRings').textContent = r.rings + r.corners;
      $('resPoints').textContent = r.points;
      var n = r.news;
      if (n.best) news.push('⭐ أعلى نقاط في هذه المرحلة!');
      if (n.ball) news.push('⚽ كرة جديدة!');
      if (n.sudden) news.push('⚡ فُتحت الركلات بلا توقف!');
      else if (n.opened > 0 && n.opened === idx + 1) news.push('🔓 فُتحت المرحلة التالية');
      if (!r.won) news.push('💡 ' + tipFor());
    }
    $('resNews').textContent = news.join(' · ');
    $('resNews').hidden = !news.length;
    $('resNext').hidden = !(mode === 'cup' && r.won && idx < FK.COUNT - 1);
    $('resAgain').textContent = mode === 'cup' && !r.won ? '↻ حاول مرة أخرى' : '↻ مرة أخرى';
    setScreen('result');
    if (J && r.stars) for (var k = 0; k < r.stars; k++) J.star(k);
  }
  function tipFor() {
    var log = st.log, count = function (k) { return log.filter(function (x) { return x === k; }).length; };
    if (count('wall') >= 2) return 'الكرة الضعيفة تصطدم بالحائط: اترك عند الأخضر تمامًا';
    if (count('over') >= 2) return 'قوة زائدة ترفع الكرة فوق العارضة: اترك أبكر قليلًا';
    if (count('save') >= 2) return 'الزوايا العليا ⭐ أبعد ما يكون عن الحارس';
    if (st.def.wind) return 'صوّب عكس اتجاه الريح قليلًا';
    return 'صوّب بعيدًا عن الحارس واترك عند الأخضر';
  }
  function pause() {
    if (screen !== 'play') return;
    if (st && st.phase === 'charge') { st.phase = 'aim'; st.charging = false; st.power = 0; }
    setScreen('pause');
  }
  function resume() { if (screen === 'pause') setScreen('play'); }
  function home() { closeRound(); setScreen(mode === 'cup' ? 'map' : 'title'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); if (st && st.phase === 'charge') { st.phase = 'aim'; st.charging = false; st.power = 0; } } });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ input */
  function aimAt(e) {
    if (!st || screen !== 'play' || st.phase !== 'aim' && st.phase !== 'charge') return;
    var p = view.toLogical(e.clientX, e.clientY), g = A.unproject(cam, p.x, p.y);
    if (!g) return;
    var ox = st.aim.x, oy = st.aim.y;
    FK.setAim(st, g.x, g.y);
    if (Math.hypot(st.aim.x - ox, st.aim.y - oy) > 0.05) { actions++; if (coach === 1 && Math.hypot(st.aim.x, st.aim.y - 1.6) > 0.6) coach = 2; }
  }
  function press(on) {
    if (!st || screen !== 'play') return;
    if (FK.charge(st, on)) { actions++; if (on && J) J.tap(); }
  }
  canvas.addEventListener('pointermove', aimAt);
  canvas.addEventListener('pointerdown', function (e) { if (e.button && e.button !== 0) return; aimAt(e); press(true); });
  window.addEventListener('pointerup', function () { if (st && st.phase === 'charge') press(false); });
  canvas.addEventListener('pointercancel', function () { if (st && st.phase === 'charge') { st.phase = 'aim'; st.charging = false; } });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code, enter = c === 'Enter' || c === 'NumpadEnter';
    if (e.repeat) { if (c === 'Space' || enter) e.preventDefault(); return; }
    if (c === 'Escape' || c === 'KeyP') {
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (screen === 'map' || screen === 'balls') setScreen('title');
      else if (screen === 'result' && c === 'Escape') setScreen(mode === 'cup' ? 'map' : 'title');
      return;
    }
    if (screen === 'title' && (enter || c === 'Space')) { e.preventDefault(); begin('cup', nextStage()); }
    else if (screen === 'pause' && (enter || c === 'Space')) { e.preventDefault(); resume(); }
    else if ((screen === 'pause' || screen === 'play') && c === 'KeyR') begin(mode, idx);
    else if (screen === 'play' && (c === 'Space' || enter)) { e.preventDefault(); press(true); }
    else if (screen === 'result' && cardT > 0.6) {
      if (c === 'KeyR') begin(mode, idx);
      else if (enter || c === 'Space') { e.preventDefault(); if (!$('resNext').hidden) begin('cup', idx + 1); else begin(mode, idx); }
    }
  });
  document.addEventListener('keyup', function (e) {
    if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && screen === 'play') press(false);
  });

  $('btnPlay').addEventListener('click', function () { begin('cup', nextStage()); });
  $('btnSudden').addEventListener('click', function () { if (FK.suddenOpen(save)) begin('sudden', 0); });
  $('btnDuo').addEventListener('click', function () { begin('duo', 0); });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setScreen('map'); });
  $('btnBalls').addEventListener('click', function () { if (J) J.tap(); setScreen('balls'); });
  $('mapBack').addEventListener('click', function () { setScreen('title'); });
  $('ballsBack').addEventListener('click', function () { setScreen('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { begin(mode, idx); });
  $('btnHome').addEventListener('click', home);
  $('resAgain').addEventListener('click', function () { begin(mode, idx); });
  $('resNext').addEventListener('click', function () { begin('cup', idx + 1); });
  $('resMap').addEventListener('click', function () { setScreen(mode === 'cup' ? 'map' : 'title'); });
  $('worlds').addEventListener('click', function (e) { var b = e.target.closest('[data-stage]'); if (b && !b.disabled) begin('cup', Number(b.dataset.stage)); });
  $('balls').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ball]');
    if (!b || b.disabled) return;
    save.ball = b.dataset.ball; persist();
    if (J) J.pop(0.6);
    paintBalls();
  });

  /* ------------------------------------------------------------ events → juice */
  function popup(text, color, size, y) {
    popups.push({ text: text, color: color || '#fff', size: size || 40, x: W / 2, y: y || 250, life: 1.4 });
    if (popups.length > 5) popups.shift();
  }
  var SAY = { goal: 'هدف! ⚽', save: 'صدّها الحارس! 🧤', wall: 'في الحائط! 🧱', post: 'القائم! 😱', over: 'فوق العارضة! ☁', wide: 'خارج المرمى!', short: 'قصيرة جدًّا!' };
  function onEvent(e) {
    if (e.type === 'kick') {
      kickT = 0;
      if (J) J.impact(Kit.clamp(e.power, 0.2, 1));
      if (coach) endCoach();
      if (!e.zone) popup(e.power < FK.SWEET ? 'ضعيفة!' : 'قوية جدًّا!', '#ffb02e', 30, 330);
    } else if (e.type === 'outcome') {
      var goal = e.kind === 'goal', b = st.ball, p = A.P(cam, b.x, Math.max(0.3, b.y), Math.max(0, b.z));
      popup(SAY[e.kind], goal ? '#5dffb0' : '#ff8a8a', goal ? 64 : 46);
      say(SAY[e.kind]);
      if (goal) {
        Kit.track.hit();
        netK = 1;
        if (J) { J.chime(2); J.streak(Math.min(8, st.streak)); }
        if (p) fx.burst(p.x, p.y, { count: Kit.motion.reduced() ? 16 : 50, colors: ['#ffe14d', '#5dffb0', '#3da9ff', '#ff7ad9', '#fff'], speed: 420, gravity: 300, life: 1.1 });
        if (!Kit.motion.reduced()) shake.add(5);
        if (e.corner) popup('+1 زاوية! ⭐', '#ffe14d', 34, 320);
        if (e.ring >= 0) { popup('+1 حلقة! 💫', '#ffd23f', 34, e.corner ? 370 : 320); if (J) J.coin(1); }
        if (mode === 'sudden' && e.mult > 1) popup('×' + LTR(e.mult) + ' سلسلة! 🔥', '#ff8a3d', 34, 420);
      } else {
        Kit.track.miss();
        if (J) { if (e.kind === 'save' || e.kind === 'wall') J.land(0.8); else if (e.kind === 'post') J.impact(1); else J.whoosh(0.4); J.error(); }
        if (e.kind === 'post' && !Kit.motion.reduced()) shake.add(6);
        if (mode === 'sudden') popup('⚽ ' + LTR(Math.max(0, e.balls)) + ' كرات باقية', '#fff', 28, 320);
      }
    } else if (e.type === 'next') {
      newKick();
      if (mode === 'duo') popup('دور اللاعب ' + LTR(st.kick % 2 + 1), st.kick % 2 ? '#7fd0ff' : '#ff8a8a', 36, 200);
    } else if (e.type === 'over') settle(e);
  }

  /* ------------------------------------------------------------ loop */
  var KEY_SPEED = 3.2;
  function update(dt) {
    cardT += dt;
    if (screen !== 'play') { stepDemo(dt); return; }
    if (!st) return;
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    // the arrows move the aim
    var K = Kit.keys, kx = (K.anyDown(['ArrowRight', 'KeyD']) ? 1 : 0) - (K.anyDown(['ArrowLeft', 'KeyA']) ? 1 : 0), ky = (K.anyDown(['ArrowUp', 'KeyW']) ? 1 : 0) - (K.anyDown(['ArrowDown', 'KeyS']) ? 1 : 0);
    if ((kx || ky) && (st.phase === 'aim' || st.phase === 'charge')) {
      FK.setAim(st, st.aim.x + kx * KEY_SPEED * dt, st.aim.y + ky * KEY_SPEED * dt * 0.7);
      actions++;
      if (coach === 1) coach = 2;
    }
    FK.step(st, dt);
    for (var i = 0; i < st.ev.length; i++) onEvent(st.ev[i]);
    st.ev.length = 0;
    if (st.phase === 'fly') { trail.push({ x: st.ball.x, y: st.ball.y, z: st.ball.z }); if (trail.length > 18) trail.shift(); Kit.stats.busy(); }
    else if (st.phase === 'done' || settled) Kit.stats.busy();
    if (settled) { resultIn -= dt; if (resultIn <= 0 && screen === 'play') { showResult(); return; } }
    kickT += dt;
    // The wall fades while aiming so the goal behind it shows, and is solid again in flight.
    wallA += ((st.phase === 'aim' || st.phase === 'charge' ? 0.5 : 1) - wallA) * Math.min(1, dt * 8);
    if (netK > 0) netK -= dt * 1.2;
    for (var p = popups.length - 1; p >= 0; p--) { popups[p].life -= dt; popups[p].y -= 24 * dt; if (popups[p].life <= 0) popups.splice(p, 1); }
    fx.update(dt);
    shake.update(dt);
    Kit.keys.endFrame();
  }
  // The title shows the first stadium with the ball waiting.
  function stepDemo(dt) {
    if (!demo) { demo = FK.create(FK.STAGES[0], 0.3, 3, { stadium: FK.STADIUMS[0] }); demo.cam = A.camera(demo.spot); }
    FK.step(demo, dt);
    FK.setAim(demo, Math.sin(demo.t * 0.7) * 2.6, 1.5 + Math.sin(demo.t * 1.1) * 0.6);
  }

  /* ------------------------------------------------------------ drawing */
  function picture(s, c0) {
    var k = Kit.clamp(view.scale * view.dpr, 0.5, 2), key = s.spot.x + ',' + s.spot.z + ',' + s.stadium.name;
    if (pic && picFor === key) return pic;
    pic = document.createElement('canvas');
    pic.width = Math.round(W * k); pic.height = Math.round(H * k);
    var c = pic.getContext('2d');
    c.scale(k, k);
    A.bake(c, c0, s.stadium, (s.spot.x * 7 + s.spot.z * 3) | 0);
    picFor = key;
    return pic;
  }
  function scene(c, s, cm, live) {
    c.drawImage(picture(s, cm), 0, 0, W, H);
    var o = s.outcome, mood = o ? (o.kind === 'goal' ? 'sad' : o.kind === 'save' ? 'happy' : null) : null;
    A.corners(c, cm, s.t);
    A.rings(c, cm, s);
    if (o && o.kind === 'goal') A.netHit(c, cm, o.x, o.y, netK);
    A.windFlag(c, cm, s.wind, s.t);
    var b = s.ball, ballFar = b.z > FK.KEEPER_Z;
    if (ballFar) drawBall(c, s, cm, live);
    A.keeper(c, cm, s, mood);
    if (!ballFar && b.z > s.wall.z) drawBall(c, s, cm, live);
    var wm = o && o.kind === 'wall' ? 'hit' : null;
    if (live && wallA < 0.98 && s.def.wall > 0) {
      // Drawn on its own layer first so the see-through men do not show their own overlaps.
      var k = pic.width / W;
      if (!wallPic || wallPic.width !== pic.width || wallPic.height !== pic.height) { wallPic = document.createElement('canvas'); wallPic.width = pic.width; wallPic.height = pic.height; }
      var wc = wallPic.getContext('2d');
      wc.setTransform(1, 0, 0, 1, 0, 0); wc.clearRect(0, 0, wallPic.width, wallPic.height);
      wc.setTransform(k, 0, 0, k, 0, 0);
      A.wall(wc, cm, s, wm);
      c.save(); c.globalAlpha = wallA; c.drawImage(wallPic, 0, 0, W, H); c.restore();
    } else A.wall(c, cm, s, wm);
    if (b.z <= s.wall.z) drawBall(c, s, cm, live);
    A.kicker(c, cm, s, live ? kickT : 0);
    if (s.phase === 'aim' || s.phase === 'charge') {
      A.guide(c, cm, FK.guide(s, 10, 0.4));
      A.reticle(c, cm, s.aim, s.t, Math.abs(s.aim.x) < FK.GW && s.aim.y < FK.GH);
    }
  }
  function drawBall(c, s, cm, live) {
    if (live && s.phase === 'fly') A.trail(c, cm, trail);
    A.ball(c, cm, s.ball, live ? save.ball : 'classic', s.t);
  }
  function render() {
    var c = ctx;
    if (screen === 'title' || screen === 'map' || screen === 'balls') {
      if (!demo) stepDemo(0);
      scene(c, demo, demo.cam, false);
      return;
    }
    if (!st) return;
    c.save();
    c.translate(shake.x, shake.y);
    scene(c, st, cam, true);
    fx.draw(c);
    c.restore();
    meter(c);
    hud(c);
    drawPopups(c);
    if (banner) drawBanner(c);
    else if (coach) drawCoach(c);
    else if (st.kick === 0 && st.phase === 'aim' && st.keeper.guessed && mode === 'cup' && idx === 3 && !tipShown.lean) bubble(c, W / 2, 170, 'الحارس يميل إلى جهة: سدّد إلى الأخرى!', '#ffe14d');
  }
  function meter(c) {
    if (st.phase !== 'aim' && st.phase !== 'charge') return;
    var x = 1170, y0 = 560, h = 330, w = 40, z0 = FK.SWEET - st.zone, z1 = FK.SWEET + st.zone;
    c.save();
    c.fillStyle = 'rgba(28,26,58,0.75)'; c.beginPath(); c.roundRect(x - w / 2 - 8, y0 - h - 12, w + 16, h + 24, 16); c.fill();
    var g = c.createLinearGradient(0, y0, 0, y0 - h);
    g.addColorStop(0, '#ffb02e'); g.addColorStop(z0, '#ffe14d'); g.addColorStop(z1, '#ffe14d'); g.addColorStop(1, '#ff5d5d');
    c.fillStyle = '#2a2850'; c.beginPath(); c.roundRect(x - w / 2, y0 - h, w, h, 10); c.fill();
    c.fillStyle = g; c.globalAlpha = 0.55; c.beginPath(); c.roundRect(x - w / 2, y0 - h, w, h, 10); c.fill(); c.globalAlpha = 1;
    c.fillStyle = '#5dffb0'; c.fillRect(x - w / 2, y0 - h * z1, w, h * (z1 - z0));
    c.strokeStyle = '#1c1a3a'; c.lineWidth = 3; c.strokeRect(x - w / 2, y0 - h * z1, w, h * (z1 - z0));
    if (st.phase === 'charge') {
      var py = y0 - h * st.power;
      c.fillStyle = '#fff'; c.strokeStyle = '#1c1a3a'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x - w / 2 - 14, py - 9); c.lineTo(x - w / 2 - 2, py); c.lineTo(x - w / 2 - 14, py + 9); c.closePath(); c.fill(); c.stroke();
      c.fillRect(x - w / 2, py - 3, w, 6); c.strokeRect(x - w / 2, py - 3, w, 6);
    }
    c.direction = 'rtl'; c.textAlign = 'center'; c.font = '700 18px Fredoka, sans-serif'; c.fillStyle = '#fff';
    c.fillText(st.phase === 'charge' ? 'اترك عند الأخضر!' : 'اضغط مطوّلًا', x - 10, y0 + 34);
    c.restore();
  }
  function hud(c) {
    c.save();
    c.fillStyle = 'rgba(28,26,58,0.6)'; c.fillRect(0, 0, W, 74);
    c.direction = 'rtl'; c.textAlign = 'right'; c.font = '700 26px Fredoka, sans-serif'; c.fillStyle = '#fff';
    var title = mode === 'duo' ? 'مواجهة لاعبَين' : mode === 'sudden' ? 'ركلات بلا توقف' : stadiumName(idx) + ' · ' + LTR(shortId(idx));
    c.fillText(title, W - 84, 46);
    c.textAlign = 'center';
    if (mode === 'sudden') {
      c.font = '30px sans-serif';
      for (var b = 0; b < 3; b++) { c.globalAlpha = b < st.balls ? 1 : 0.2; c.fillText('⚽', 560 + b * 40, 48); }
      c.globalAlpha = 1;
      c.font = '700 26px Fredoka, sans-serif'; c.fillStyle = '#ffe14d';
      c.fillText('⭐ ' + LTR(st.points), 400, 46);
      if (st.streak >= 2) { c.fillStyle = '#ff8a3d'; c.fillText('🔥 ' + LTR(st.streak) + ' ×' + LTR(FK.mult(st.streak)), 250, 46); }
    } else if (mode === 'duo') {
      c.font = '700 28px Fredoka, sans-serif';
      c.fillStyle = st.kick % 2 ? '#fff' : '#ff8a8a'; c.fillText('ل1: ' + LTR(st.duo[0]), 680, 46);
      c.fillStyle = st.kick % 2 ? '#7fd0ff' : '#fff'; c.fillText('ل2: ' + LTR(st.duo[1]), 520, 46);
      c.fillStyle = '#fff'; c.font = '700 18px Fredoka, sans-serif'; c.fillText('ركلة ' + LTR(Math.min(10, st.kick + 1) + '/10'), 380, 46);
    } else {
      for (var k = 0; k < FK.KICKS; k++) {
        var res = st.log[k], x = 700 - k * 46;
        c.fillStyle = res === 'goal' ? '#5dffb0' : res ? '#ff6b6b' : k === st.kick ? '#ffe14d' : 'rgba(255,255,255,0.25)';
        c.beginPath(); c.arc(x, 38, 16, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#1c1a3a'; c.font = '700 18px Fredoka, sans-serif';
        c.fillText(res === 'goal' ? '⚽' : res ? '✖' : '', x, 45);
      }
      c.fillStyle = '#fff'; c.font = '700 22px Fredoka, sans-serif';
      c.fillText('🎯 ' + LTR(st.goals + '/' + st.def.need), 420, 46);
      c.fillStyle = '#ffe14d'; c.fillText('⭐ ' + LTR(st.points), 300, 46);
    }
    if (st.wind) { c.fillStyle = '#cfe8ff'; c.font = '700 22px Fredoka, sans-serif'; c.fillText('💨 ' + (st.wind > 0 ? '→' : '←') + ' ' + LTR(Math.abs(st.wind).toFixed(1)), 160, 46); }
    c.restore();
  }
  function bubble(c, x, y, text, bg) {
    c.save();
    c.direction = 'rtl'; c.font = '700 24px Fredoka, sans-serif'; c.textAlign = 'center';
    var tw = c.measureText(text).width + 32;
    x = Kit.clamp(x, tw / 2 + 8, W - tw / 2 - 8);
    c.fillStyle = bg; c.strokeStyle = '#1c1a3a'; c.lineWidth = 4;
    c.beginPath(); c.roundRect(x - tw / 2, y - 24, tw, 46, 23); c.fill(); c.stroke();
    c.fillStyle = '#1c1a3a'; c.fillText(text, x, y + 8);
    c.restore();
  }
  function drawCoach(c) {
    if (coach === 1) bubble(c, W / 2, 140, 'حرّك الفأرة (أو الأسهم) لتصوّب على المرمى 🎯', '#ffe14d');
    else if (st.phase === 'charge') bubble(c, 980, 380, 'اترك الآن عند الأخضر! ⬅', '#5dffb0');
    else bubble(c, W / 2, 140, 'اضغط مطوّلًا (أو مسافة) واترك عند الأخضر ⚽', '#5dffb0');
  }
  function drawBanner(c) {
    var k = Math.min(1, banner.t * 2);
    c.save();
    c.globalAlpha = k;
    // over the sky and the top of the stands, so the goal stays in sight
    c.fillStyle = 'rgba(28,26,58,0.82)'; c.fillRect(0, 84, W, banner.sub ? 104 : 70);
    c.direction = 'rtl'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '700 36px Fredoka, sans-serif';
    c.fillText(banner.text, W / 2, 132);
    if (banner.sub) { c.font = '700 22px Fredoka, sans-serif'; c.fillStyle = '#ffe14d'; c.fillText(banner.sub, W / 2, 172); }
    c.restore();
    if (banner.sub && mode === 'cup' && idx === 3) tipShown.lean = true;
  }
  function drawPopups(c) {
    c.save();
    c.direction = 'rtl'; c.textAlign = 'center';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      c.lineWidth = 8; c.strokeStyle = '#1c1a3a'; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  window.__game = {
    get state() {
      var b = st ? st.ball : null;
      return {
        screen: screen, mode: mode, level: idx, id: mode === 'duo' ? 'duo' : mode === 'sudden' ? 'sudden' : 'w' + shortId(idx),
        time: st ? Math.round(st.t * 1000) / 1000 : 0, actions: actions, phase: st ? st.phase : '',
        aimX: st ? r2(st.aim.x) : 0, aimY: st ? r2(st.aim.y) : 0, power: st ? r2(st.power) : 0, zone: st ? r2(st.zone) : 0,
        charging: !!(st && st.charging), shots: st ? st.shots : 0, kick: st ? st.kick : 0, goals: st ? st.goals : 0,
        score: st ? st.points : 0, rings: st ? st.rings : 0, corners: st ? st.corners : 0, need: st ? st.def.need : 0, wind: st ? st.wind : 0,
        balls: st ? st.balls : 0, streak: st ? st.streak : 0, lean: st ? st.keeper.lean : 0, guessed: !!(st && st.keeper.guessed),
        ball: b ? { x: r2(b.x), y: r2(b.y), z: r2(b.z) } : null, keeper: st ? r2(st.keeper.x) : 0,
        outcome: st && st.outcome ? st.outcome.kind : '', over: !!(st && st.over), stars: settled && !settled.duo && !settled.sudden ? settled.stars : 0,
        duo: st && st.duo ? st.duo.slice() : null, coach: coach, tier: mode === 'sudden' ? ddaSudden.tier : dda.tier, ballSkin: save.ball, banner: !!banner
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    world: function () { return st; },
    // the picture point of a spot on the goal (for tests that aim with the mouse)
    goalPoint: function (x, y) { var p = A.P(cam, x, y, 0); if (!p) return null; var r = canvas.getBoundingClientRect(); return { x: r.left + p.x * view.scale, y: r.top + p.y * view.scale }; },
    start: function (m, i) { begin(m || 'cup', i || 0); }
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();

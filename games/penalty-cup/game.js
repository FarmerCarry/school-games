/* كأس الترجيح — screens, the shootout's turns, aiming and the power ring, keeping goal with
 * the gloves, the two-player secret picks, the scoreboard and sounds, around the rules
 * (engine.js) and the drawing (art.js). A cup match, a striker run or a two-player match is
 * one Kit.stats round. */
(function () {
  'use strict';
  var Kit = window.Kit, PC = window.PC, A = PC.art, J = Kit.juice, M = Math;
  var $ = function (id) { return document.getElementById(id); };
  var W = A.W, H = A.H;
  var canvas = $('game');
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5 });
  var g = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 5 });
  Kit.muteButton();
  var fmt = Kit.fmt;

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('penalty-cup');
  var save = PC.loadSave(store.get('save_v1', null));
  var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() { if (store.set('save_v1', save) === false) { saveUI.failed(); return false; } saveUI.saved(); return true; }
  var dda = Kit.dda('penalty-cup', { id: 'cup', target: 0.6, start: 0.4 });
  function gloves() { var gl = PC.GLOVES.filter(function (x) { return x.id === save.equippedGlove; })[0] || PC.GLOVES[0]; return gl.colors; }
  var HERO = { id: 'you', name: 'أنت', colors: ['#1dd1a1', '#1b1640'] };
  var P2 = { id: 'p2', name: 'اللاعب 2', colors: ['#3ec1ff', '#1b1640'] };

  /* ------------------------------------------------------------ state */
  var screen = 'title', G = null, time = 0, open = false;
  var mouse = { x: W / 2, y: 300, moved: false };
  var SCREENS = { title: 'scrTitle', cup: 'scrCup', shop: 'scrShop', pause: 'scrPause', over: 'scrOver' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('hud').hidden = !(s === 'play' || s === 'pause');
    document.body.dataset.screen = s;
    if (s === 'title') paintTitle();
    if (s === 'cup') paintCup();
    if (s === 'shop') paintShop();
    if (s === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function say(t) { $('live').textContent = t; }
  function totalStars() { return save.stars.reduce(function (a, b) { return a + b; }, 0); }
  function paintTitle() {
    $('tStars').textContent = totalStars();
    $('tCoins').textContent = fmt(save.coins);
    $('tStreak').textContent = save.bestStreak;
  }
  var ICONS = { tiger: '🐯', pirate: '🏴‍☠️', ninja: '🥷', mech: '🤖', king: '👑' };
  function paintCup() {
    $('cupList').innerHTML = PC.TEAMS.map(function (t, i) {
      var locked = i > save.unlocked, st = save.stars[i];
      return '<button type="button" class="team' + (locked ? ' locked' : '') + (i === save.unlocked && !st ? ' next' : '') + '" data-i="' + i + '"' + (locked ? ' aria-disabled="true"' : '') + '><span class="ic">' + (locked ? '🔒' : ICONS[t.mascot]) + '</span>' + t.name + '<small>' + t.stage + '</small><span class="st">' + '★★★'.slice(0, st) + '<span style="opacity:.25">' + '★★★'.slice(st) + '</span></span></button>';
    }).join('');
  }
  function paintShop() {
    $('sCoins').textContent = fmt(save.coins);
    var box = $('gloveList');
    box.innerHTML = PC.GLOVES.map(function (gl) {
      var own = save.ownedGloves[gl.id], on = save.equippedGlove === gl.id;
      return '<button type="button" class="gl' + (on ? ' on' : '') + '" data-id="' + gl.id + '" aria-pressed="' + on + '"><canvas width="128" height="128"></canvas><span><b>' + gl.name + '</b><small>' + (on ? '✔ تلبسه' : own ? 'البس' : '🪙 ' + gl.cost) + '</small></span></button>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('canvas'), function (c, i) {
      var cg = c.getContext('2d');
      A.glove(cg, 44, 70, 34, PC.GLOVES[i].colors); A.glove(cg, 84, 60, 34, PC.GLOVES[i].colors);
    });
  }

  /* ------------------------------------------------------------ matches */
  // mode: 'cup' (team i), 'striker' or 'duo'
  function start(mode, i) {
    if (open) { Kit.stats.end('quit'); open = false; }
    var team = mode === 'cup' ? PC.TEAMS[i] : mode === 'duo' ? P2 : { id: 'striker', name: 'حارس التحدي', mascot: 'mech', colors: ['#7b5cff', '#1b1640'], keep: 0.2, stars: [0, 0, 0] };
    G = { mode: mode, ti: i || 0, team: team, m: PC.match(team, 1 + M.floor(M.random() * 1e9)), r: PC.rng(1 + M.floor(M.random() * 1e9)),
      phase: 'intro', role: 'shoot', t: 0, aim: { x: 0.5, y: 0.6 }, aimMoved: false, ringT: 0, glove: { x: 0, y: 0.4 }, dive: -1, fire: 0, armed: null,
      shot: null, kick: null, shots: 0, actions: 0, score: 0, time: 0, streak: 0, lives: 3, result: null, duo: null, tutorial: !save.tutDone,
      keepBoost: mode === 'cup' ? (dda.level - 0.5) * 0.2 : 0 };
    if (mode === 'cup') G.team = Object.assign({}, team, { keep: PC.clamp(team.keep + G.keepBoost, 0.1, 0.95) });
    open = true;
    Kit.stats.round(mode === 'cup' ? team.id : mode === 'striker' ? 'endless' : 'duo');
    if (mode === 'cup') Kit.track.tier(dda.tier);
    if (G.tutorial && mode === 'cup') Kit.stats.tutorial('start');
    fx.clear();
    $('nYou').textContent = mode === 'duo' ? 'اللاعب 1' : 'أنت';
    $('nThem').textContent = mode === 'striker' ? 'المحاولات' : team.name;
    $('stage').textContent = mode === 'cup' ? team.stage : mode === 'striker' ? 'تحدي الهدّاف' : 'مباراة لاعبَين';
    Kit.keys.reset();
    setScreen('play');
    banner(mode === 'cup' ? team.stage + '<small>' + team.name + ' ' + ICONS[team.mascot] + '</small>' : mode === 'striker' ? 'تحدي الهدّاف 🎯<small>سجّل حتى تُخطئ 3 مرات</small>' : 'لاعبان 👥<small>اختر سرًّا: اللاعب 1 بالحروف، اللاعب 2 بالأسهم</small>', '', 1.5);
    paintBoard();
    say(mode === 'cup' ? team.stage + ' ضد ' + team.name : 'بدأت المباراة');
  }
  function nextTurn() {
    G.t = 0; G.shot = null; G.kick = null; G.dive = -1; G.result = null;
    G.role = G.mode === 'striker' || G.m.turn === 'shoot' ? 'shoot' : 'keep';
    if (G.mode === 'duo') { G.phase = 'pick'; G.duo = { s: 4, k: 4, sl: false, kl: false }; paintBoard(); return; }
    if (G.mode === 'striker' || G.m.turn === 'shoot') { G.phase = 'aim'; G.ringT = 0; G.aimMoved = false; }
    else { G.phase = 'tell'; G.kick = PC.kick(G.team, G.r, G.m.them.length); G.glove = { x: 0, y: 0.4 }; }
    paintBoard();
  }
  function kickNow(kind) {
    if (G.phase !== 'aim') return;
    kind = kind || 'normal';
    if (kind === 'fire' && G.fire < 1) return;
    var size = PC.ring(G.ringT, G.mode === 'striker' ? PC.endless(G.streak).ring : 1 + G.ti * 0.08);
    var q = kind === 'chip' ? 0.8 : PC.quality(size);
    var team = G.mode === 'striker' ? Object.assign({}, G.team, { keep: PC.endless(G.streak).keep }) : G.team;
    G.shot = PC.shoot(G.aim, q, kind, team, G.r);
    if (kind === 'fire') G.fire = 0;
    G.phase = 'flight'; G.t = 0; G.shots++; G.actions++;
    Kit.stats.act();
    if (J) J.impact(0.5 + q * 0.4);
    if (q >= 1 && kind === 'normal') pop('مثالية! ⭐', '#3ddc84');
    paintBoard();
  }
  // a dive commits the gloves where they are; it lasts PC.DIVE seconds, so diving long
  // before the kick wastes it
  function dive() {
    if (!(G.phase === 'tell' || G.phase === 'runup' || G.phase === 'kflight') || G.dive >= 0) return;
    G.dive = 0;
    G.actions++;
    Kit.stats.act();
    if (J) J.whoosh(0.7);
  }
  // a kick is over: score it, record it, show it
  function settle(ev) {
    var pts = PC.points(ev);
    G.score += pts;
    if (ev.type === 'goal' || ev.type === 'save') G.fire = M.min(1, G.fire + (ev.golden ? 1 : ev.perfect || ev.corner ? 0.5 : 0.34));
    if (G.mode === 'striker') {
      if (ev.type === 'goal') G.streak++; else G.lives--;
    } else if (G.mode === 'duo') {
      PC.record(G.m, ev.side, ev.type === 'goal');
    } else {
      PC.record(G.m, ev.side, ev.type === 'goal');
    }
    if (G.tutorial && G.mode === 'cup' && ev.side === 'them') { G.tutorial = false; save.tutDone = true; Kit.stats.tutorial('done'); persist(); }
    var line = { goal: ev.side === 'you' || G.mode === 'striker' ? 'جووول! ⚽' : 'هدف لهم', save: ev.side === 'them' && G.mode !== 'duo' ? (ev.golden ? 'تصدٍّ ذهبي! 🧤✨' : 'تصدٍّ رائع! 🧤') : 'تصدّى الحارس!', miss: ev.why === 'over' ? 'فوق العارضة!' : 'خارج المرمى!', post: 'القائم! 🔔' }[ev.type];
    if (G.mode === 'duo') line = ev.type === 'goal' ? 'جووول! ⚽' : ev.type === 'save' ? 'تصدٍّ! 🧤' : line;
    var good = (ev.side === 'you') === (ev.type === 'goal') || G.mode === 'duo' && ev.type === 'goal';
    if (G.mode === 'striker') good = ev.type === 'goal';
    var sub = pts ? '+' + pts : '';
    if (ev.corner) sub = 'في الزاوية! ' + sub; else if (ev.perfect && ev.type === 'goal') sub = 'تسديدة مثالية ' + sub;
    banner(line + (sub ? '<small>' + sub + '</small>' : ''), ev.golden ? 'gold' : good ? 'good' : 'bad', 1.2);
    if (ev.type === 'goal') {
      if (J) { J.levelUp(); } if (Kit.audio) Kit.audio.noise({ dur: 0.9, vol: 0.18, filter: 1800, to: 600 });
      shake.add(6); G.cheer = 1.6;
      fx.burst(A.gx(ev.x), A.gy(ev.y), { count: 40, colors: ['#ffd23f', '#ffffff', G.mode === 'cup' && ev.side === 'them' ? G.team.colors[0] : '#3ddc84'], speed: 420, life: 0.9, size: 8 });
    } else if (ev.type === 'save') {
      if (J) { J.impact(0.8); if (ev.side === 'them' || G.mode === 'duo') J.chime(ev.golden ? 3 : 2); }
      shake.add(4);
      fx.burst(A.gx(ev.x), A.gy(ev.y), { count: ev.golden ? 40 : 18, colors: ev.golden ? ['#ffd23f', '#fff'] : ['#ffffff', '#3ec1ff'], speed: 320, life: 0.6, size: 7 });
    } else if (ev.type === 'post') { if (Kit.audio) Kit.audio.tone({ freq: 1400, to: 900, type: 'square', dur: 0.25, vol: 0.12 }); }
    else if (J) J.fail();
    say(line.replace(/<[^>]+>/g, ''));
    G.phase = 'result'; G.t = 0; G.last = ev;
    paintBoard();
  }
  function afterResult() {
    if (G.mode === 'striker') {
      if (G.lives <= 0) return finish();
      return nextTurn();
    }
    if (G.m.done) return finish();
    nextTurn();
  }
  function finish() {
    var won = G.mode === 'striker' ? true : G.m.winner === 'you';
    var title, sub, stars = 0, coins = 0, best = 0;
    if (G.mode === 'cup') {
      var i = G.ti;
      stars = PC.starsFor(PC.TEAMS[i], G.score, won);
      coins = PC.coinsFor(G.score, won);
      save.stars[i] = M.max(save.stars[i], stars);
      if (won && i + 1 < PC.TEAMS.length) save.unlocked = M.max(save.unlocked, i + 1);
      if (won && i === PC.TEAMS.length - 1) save.cups++;
      save.bestScore = M.max(save.bestScore, G.score);
      dda.result(won ? 1 : M.min(0.7, PC.goals(G.m.you) / 6));
      Kit.stats.end(won ? 'win' : 'lose', G.score);
      title = won ? (i === PC.TEAMS.length - 1 ? 'بطل الكأس! 🏆' : 'فزت! 🎉') : 'خسرت هذه المرة';
      sub = PC.goals(G.m.you) + ' - ' + PC.goals(G.m.them) + ' ضد ' + G.team.name;
      best = save.bestScore;
    } else if (G.mode === 'striker') {
      coins = PC.coinsFor(G.score, false);
      var rec = G.streak > save.bestStreak;
      save.bestStreak = M.max(save.bestStreak, G.streak);
      Kit.stats.end('end', G.streak);
      title = rec ? 'رقم قياسي! 🎯' : 'انتهى التحدي';
      sub = 'سجّلت ' + G.streak + ' ' + (G.streak === 1 ? 'هدفًا' : G.streak === 2 ? 'هدفين' : G.streak <= 10 ? 'أهداف' : 'هدفًا');
      best = save.bestStreak;
    } else {
      var a = PC.goals(G.m.you), b = PC.goals(G.m.them);
      Kit.stats.end('end');
      title = a > b ? 'فاز اللاعب 1! 🎉' : 'فاز اللاعب 2! 🎉';
      sub = a + ' - ' + b;
    }
    open = false;
    save.coins += coins;
    persist();
    $('oTitle').textContent = title;
    $('oSub').textContent = sub;
    $('oStars').innerHTML = G.mode === 'cup' ? [0, 1, 2].map(function (k) { return '<span class="' + (k < stars ? '' : 'off') + '">⭐</span>'; }).join('') : '';
    $('oScore').textContent = fmt(G.mode === 'striker' ? G.streak : G.score);
    $('oCoins').textContent = '+' + coins;
    $('oBest').textContent = fmt(best);
    $('oBest').parentNode.hidden = G.mode === 'duo';
    var canNext = G.mode === 'cup' && won && G.ti + 1 < PC.TEAMS.length;
    $('btnNext').hidden = !canNext;
    $('oNext').textContent = canNext ? 'التالي: ' + PC.TEAMS[G.ti + 1].name + ' ' + ICONS[PC.TEAMS[G.ti + 1].mascot] : G.mode === 'cup' && !won ? 'نصيحة: اضغط عندما تكون الدائرة خضراء، وسدّد في الزوايا العليا!' : '';
    G.phase = 'over';
    if (J) { if (won && G.mode !== 'duo') J.levelUp(); }
    setScreen('over');
    say(title + '. ' + sub);
  }

  /* ------------------------------------------------------------ HUD */
  var bannerT = 0;
  function banner(html, cls, life) { var b = $('banner'); b.innerHTML = html; b.className = 'banner ' + (cls || ''); b.hidden = false; bannerT = life || 1.2; }
  var pops = [];
  function pop(text, color) { pops.push({ text: text, color: color, t: 0 }); }
  function dots(list, n) {
    var html = '';
    for (var i = 0; i < M.max(n, list.length); i++) html += '<i class="' + (i < list.length ? (list[i] ? 'g' : 'x') : '') + '"></i>';
    return html;
  }
  function paintBoard() {
    if (!G) return;
    if (G.mode === 'striker') {
      $('scYou').textContent = G.streak;
      $('scThem').textContent = '❤'.repeat(M.max(0, G.lives));
      $('dotsYou').innerHTML = ''; $('dotsThem').innerHTML = '';
    } else {
      $('scYou').textContent = PC.goals(G.m.you);
      $('scThem').textContent = PC.goals(G.m.them);
      $('dotsYou').innerHTML = dots(G.m.you, PC.KICKS);
      $('dotsThem').innerHTML = dots(G.m.them, PC.KICKS);
    }
    var shooting = G.role === 'shoot';
    var t = $('turn');
    t.textContent = G.mode === 'duo' ? (shooting ? '⚽ اللاعب 1 يسدّد' : '⚽ اللاعب 2 يسدّد') : shooting ? '⚽ دورك: سدّد!' : '🧤 دورك: احرس المرمى!';
    t.classList.toggle('keep', !shooting);
    document.querySelector('.side.you').classList.toggle('on', shooting);
    document.querySelector('.side.them').classList.toggle('on', !shooting && G.mode !== 'striker');
    $('specials').hidden = G.mode === 'duo' || !shooting;
    $('fireBar').style.width = (G.fire * 100) + '%';
    $('btnFire').disabled = !(G.fire >= 1 && G.phase === 'aim');
    $('btnChip').disabled = G.phase !== 'aim';
  }
  function prompt() {
    var p = '';
    if (G.phase === 'aim') p = G.tutorial || G.shots < 2 ? '🎯 حرّك الفأرة أو الأسهم للتصويب، واضغط <kbd>مسافة</kbd> أو انقر عندما تكون الدائرة <b style="color:#1aa860">خضراء</b>!' : '🎯 صوّب واضغط عند الأخضر';
    else if (G.phase === 'tell' || G.phase === 'runup') p = G.tutorial ? '👀 انظر أين ينظر المسدّد! حرّك القفازين بالفأرة أو الأسهم، واضغط <kbd>مسافة</kbd> للقفز لحظة التسديد' : '🧤 حرّك القفازين واقفز بـ <kbd>مسافة</kbd>';
    else if (G.phase === 'kflight') p = '🧤 اقفز الآن!';
    else if (G.phase === 'pick') p = 'اللاعب 1: <kbd>A</kbd><kbd>D</kbd> <kbd>W</kbd><kbd>S</kbd> ثم <kbd>مسافة</kbd> · اللاعب 2: الأسهم ثم <kbd>Enter</kbd>';
    var el = $('prompt');
    if (el.innerHTML !== p) el.innerHTML = p;
  }

  /* ------------------------------------------------------------ input */
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var c = e.code;
    if (screen === 'title' && (c === 'Enter' || c === 'Space')) { e.preventDefault(); playNext(); return; }
    if (screen === 'pause' && (c === 'KeyP' || c === 'Escape' || c === 'Enter' || c === 'Space')) { e.preventDefault(); resume(); return; }
    if (screen === 'over' && (c === 'Enter' || c === 'Space') && G && G.t > 0.4) { e.preventDefault(); if (!$('btnNext').hidden) start('cup', G.ti + 1); else again(); return; }
    if ((screen === 'cup' || screen === 'shop') && c === 'Escape') { setScreen('title'); return; }
  });
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !G || e.button !== 0) return;
    var p = view.toLogical(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y; mouse.moved = true;
    if (G.phase === 'aim') { setAimFromMouse(); kickNow('normal'); }
    else if ((G.phase === 'tell' || G.phase === 'runup' || G.phase === 'kflight') && G.dive < 0) dive();
  });
  window.addEventListener('pointermove', function (e) {
    var p = view.toLogical(e.clientX, e.clientY);
    if (M.abs(p.x - mouse.x) + M.abs(p.y - mouse.y) > 3) { mouse.x = p.x; mouse.y = p.y; mouse.moved = true; }
  });
  function setAimFromMouse() { var q = A.toGoal(mouse.x, mouse.y); G.aim.x = PC.clamp(q.x, -1.15, 1.15); G.aim.y = PC.clamp(q.y, 0.03, 1.15); G.aimMoved = true; }
  // the gloves chase the mouse at a keeper's speed, so a save still takes reading the kicker
  function setGloveFromMouse(dt) {
    var q = A.toGoal(mouse.x, mouse.y), tx = PC.clamp(q.x, -1.1, 1.1), ty = PC.clamp(q.y, 0, 1.1);
    var dx = tx - G.glove.x, dy = ty - G.glove.y, L = M.sqrt(dx * dx + dy * dy), s = M.min(L, GLOVE_SPEED * (dt || 1 / 60));
    if (L > 1e-6) { G.glove.x += dx / L * s; G.glove.y += dy / L * s; }
  }
  var GLOVE_SPEED = 3.5;
  function input(dt) {
    var K = Kit.keys;
    if (G.mode === 'duo') return duoInput();
    var dx = (K.anyDown(['ArrowRight', 'KeyD']) ? 1 : 0) - (K.anyDown(['ArrowLeft', 'KeyA']) ? 1 : 0);
    var dy = (K.anyDown(['ArrowUp', 'KeyW']) ? 1 : 0) - (K.anyDown(['ArrowDown', 'KeyS']) ? 1 : 0);
    if (dx || dy) mouse.moved = false;
    if (G.phase === 'aim') {
      if (dx || dy) { G.aim.x = PC.clamp(G.aim.x + dx * 1.3 * dt, -1.1, 1.1); G.aim.y = PC.clamp(G.aim.y + dy * 1.1 * dt, 0.03, 1.1); G.aimMoved = true; }
      else if (mouse.moved) setAimFromMouse();
      else if (!G.aimMoved) { G.aim.x = M.sin(G.t * 1.1) * 0.8; G.aim.y = 0.55 + M.sin(G.t * 1.9) * 0.3; } // a slow sweep until the child aims
      if (K.anyPressed(['Space', 'Enter'])) kickNow('normal');
      else if (K.pressed('KeyC')) kickNow('chip');
      else if (K.pressed('KeyF')) kickNow('fire');
    } else if ((G.phase === 'tell' || G.phase === 'runup' || G.phase === 'kflight') && G.dive < 0) {
      if (dx || dy) { G.glove.x = PC.clamp(G.glove.x + dx * 2.8 * dt, -1.1, 1.1); G.glove.y = PC.clamp(G.glove.y + dy * 2.4 * dt, 0, 1.1); }
      else if (mouse.moved) setGloveFromMouse(dt);
    }
    if ((G.phase === 'tell' || G.phase === 'runup' || G.phase === 'kflight') && K.anyPressed(['Space', 'Enter'])) dive();
  }
  var COLS = [-0.68, 0, 0.68], ROWS = [0.28, 0.75];
  function duoInput() {
    if (G.phase !== 'pick') return;
    var K = Kit.keys, d = G.duo, p1Shoots = G.role === 'shoot';
    // P1 keys move P1's pick, P2 keys move P2's pick; each locks with their own key
    function move(which, l, r, u, dn) {
      var key = which === 'p1' ? (p1Shoots ? 's' : 'k') : (p1Shoots ? 'k' : 's'), lock = key + 'l';
      if (d[lock]) return;
      var col = d[key] % 3, row = M.floor(d[key] / 3);
      if (K.pressed(l)) col = M.max(0, col - 1);
      if (K.pressed(r)) col = M.min(2, col + 1);
      if (K.pressed(u)) row = 1;
      if (K.pressed(dn)) row = 0;
      d[key] = row * 3 + col;
    }
    move('p1', 'KeyA', 'KeyD', 'KeyW', 'KeyS');
    move('p2', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown');
    if (K.pressed('Space')) { if (p1Shoots) d.sl = true; else d.kl = true; G.actions++; if (J) J.tap(); }
    if (K.pressed('Enter') || K.pressed('NumpadEnter')) { if (p1Shoots) d.kl = true; else d.sl = true; G.actions++; if (J) J.tap(); }
    if (d.sl && d.kl) {
      var sx = COLS[d.s % 3], sy = ROWS[M.floor(d.s / 3)], kx = COLS[d.k % 3], ky = ROWS[M.floor(d.k / 3)];
      var save_ = d.s === d.k || (d.s % 3 === d.k % 3 && G.r() < 0.5);
      G.shot = { x: sx + (G.r() - 0.5) * 0.2, y: sy + (G.r() - 0.5) * 0.15, T: 0.6, q: 1, kind: 'normal', result: save_ ? 'save' : 'goal', keeper: { x: kx, y: ky, dive: d.k % 3 - 1 } };
      G.phase = 'flight'; G.t = 0; G.shots++;
      if (J) J.impact(0.8);
    }
  }

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    time += dt;
    fx.update(dt); shake.update(dt);
    if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').hidden = true;
    for (var i = pops.length - 1; i >= 0; i--) if ((pops[i].t += dt) > 0.9) pops.splice(i, 1);
    if (G && G.cheer > 0) G.cheer -= dt;
    if (screen === 'over' && G) G.t += dt;
    if (screen !== 'play' || !G) { Kit.keys.endFrame(); return; }
    if (Kit.keys.anyPressed(['KeyP', 'Escape'])) { pause(); Kit.keys.endFrame(); return; }
    G.t += dt; G.time += dt;
    input(dt);
    if (G.dive >= 0 && (G.phase === 'tell' || G.phase === 'runup' || G.phase === 'kflight')) G.dive += dt;
    switch (G.phase) {
      case 'intro': if (G.t > 1.2) nextTurn(); break;
      case 'aim': G.ringT += dt; break;
      case 'flight':
        if (G.t >= G.shot.T) {
          var s = G.shot, side = G.role === 'shoot' ? 'you' : 'them';
          settle({ type: s.result, side: side, x: s.x, y: s.y, perfect: s.perfect, corner: s.corner, kind: s.kind, why: s.why });
        }
        break;
      case 'tell': if (G.t > G.kick.tell + 0.35) { G.phase = 'runup'; G.t = 0; } break;
      case 'runup': if (G.t > 0.45) { G.phase = 'kflight'; G.t = 0; if (J) J.impact(0.6); } break;
      case 'kflight':
        if (G.t >= G.kick.T) {
          var k = G.kick, res = PC.stop(k, G.glove, G.dive);
          var out = { type: res.saved ? 'save' : 'goal', side: 'them', x: k.x, y: k.y, golden: res.golden };
          settle(out);
        }
        break;
      case 'result': if (G.t > 1.35) afterResult(); break;
    }
    if (screen === 'play') { prompt(); if (G.phase === 'aim') { $('btnFire').disabled = G.fire < 1; $('btnChip').disabled = false; } }
    Kit.keys.endFrame();
  }

  function render() {
    var team = G ? G.team : PC.TEAMS[M.min(save.unlocked, 4)];
    if (team.id === 'p2' || team.id === 'striker') team = Object.assign({}, team, { mascot: team.mascot || 'hero' });
    g.save();
    if (shake.x || shake.y) g.translate(shake.x, shake.y);
    A.stadium(g, team.id === 'p2' || team.id === 'striker' ? PC.TEAMS[2] : team, time, G && G.cheer > 0);
    A.goalBack(g);
    var shooting = !G || G.role === 'shoot';
    var ph = G ? G.phase : 'idle';
    // the net bulges where a goal went in
    var bulge = G && ph === 'result' && G.last && G.last.type === 'goal' ? { x: A.gx(G.last.x), y: A.gy(G.last.y), k: 40 * M.max(0, 1 - G.t) } : null;
    A.net(g, bulge);
    // ball position
    var ball = ballPos();
    // the keeper (theirs when you shoot, yours when you keep)
    var keeperTeam = shooting ? (G && G.mode === 'duo' ? P2 : team) : HERO;
    var mascot = shooting ? (G && G.mode === 'duo' ? 'hero' : team.mascot || 'hero') : 'hero';
    var kp = keeperPose(shooting, ph);
    if (ball.behind) drawBall(ball);
    A.keeper(g, kp.x, kp.y, 210, keeperTeam, shooting && !(G && G.mode === 'duo') ? team.colors : gloves(), kp.pose, time, mascot);
    A.frame(g);
    if (!ball.behind) drawBall(ball);
    // the glance and the gloves' target when keeping
    if (G && !shooting && (ph === 'tell' || ph === 'runup' || ph === 'kflight')) {
      if (ph === 'tell') {
        var k = G.kick, a = M.min(1, G.t / 0.2) * (G.t > k.tell ? M.max(0, 1 - (G.t - k.tell) / 0.3) : 1);
        var look = k.fake && G.t < k.tell * 0.55 ? k.fake : k.look;
        A.glance(g, A.gx(look.x), A.gy(look.y), a * 0.85);
      }
      g.globalAlpha = 0.6; A.glove(g, A.gx(G.glove.x), A.gy(G.glove.y), 22, gloves()); g.globalAlpha = 1;
    }
    // the kicker at the spot
    var kickerTeam = shooting ? (G && G.mode === 'duo' ? HERO : HERO) : team;
    var kk = !G ? 0 : shooting ? (ph === 'aim' ? 0.35 : ph === 'flight' || ph === 'result' ? 1 : 0) : (ph === 'runup' ? G.t / 0.45 : ph === 'kflight' || ph === 'result' ? 1 : 0);
    A.kicker(g, A.SPOT.x - 70, A.SPOT.y + 40, 180, kickerTeam, shooting ? 'hero' : team.mascot || 'hero', kk, time);
    // aim and ring
    if (G && ph === 'aim') {
      A.path(g, A.SPOT.x, A.SPOT.y, A.gx(G.aim.x), A.gy(G.aim.y));
      A.reticle(g, A.gx(G.aim.x), A.gy(G.aim.y), time, G.fire >= 1 ? '#ff7a1f' : '#ffd23f');
      A.ring(g, A.SPOT.x, A.SPOT.y, 26, PC.ring(G.ringT, G.mode === 'striker' ? PC.endless(G.streak).ring : 1 + G.ti * 0.08));
    }
    if (G && ph === 'pick') duoMarks();
    fx.draw(g);
    for (var i = 0; i < pops.length; i++) {
      var p = pops[i];
      g.globalAlpha = M.max(0, 1 - p.t / 0.9);
      g.font = '900 44px Baloo, sans-serif'; g.textAlign = 'center'; g.lineWidth = 8; g.strokeStyle = '#1b1640'; g.lineJoin = 'round';
      g.strokeText(p.text, A.SPOT.x, A.SPOT.y - 70 - p.t * 60); g.fillStyle = p.color; g.fillText(p.text, A.SPOT.x, A.SPOT.y - 70 - p.t * 60);
      g.globalAlpha = 1;
    }
    g.restore();
  }
  function ballPos() {
    var sp = A.SPOT;
    if (!G) return { x: sp.x, y: sp.y, r: 26, behind: false };
    var s = G.shot || (G.kick && (G.phase === 'kflight' || G.phase === 'result') ? G.kick : null);
    var fl = G.phase === 'flight' || G.phase === 'kflight', res = G.phase === 'result';
    if (!s || !(fl || res)) return { x: sp.x, y: sp.y, r: 26, behind: false };
    var T = s.T || 0.7, f = fl ? M.min(1, G.t / T) : 1;
    var tx = A.gx(s.x), ty = A.gy(s.y);
    var out = G.last && res ? G.last.type : null;
    if (res) {
      // after: in the net, bounced off the keeper, or flying on
      if (out === 'save') { var b = G.t; return { x: tx + (s.x > 0 ? 1 : -1) * b * 260, y: ty + b * 180 + b * b * 200, r: 16, behind: false }; }
      if (out === 'miss') return { x: tx + (s.x > 0 ? 1 : -1) * G.t * 120, y: ty - G.t * 90, r: 12, behind: true };
      if (out === 'post') return { x: tx - (s.x > 0 ? 1 : -1) * G.t * 200, y: ty + G.t * 220, r: 15, behind: false };
      return { x: tx, y: M.min(A.gy(0) - 10, ty + G.t * 120), r: 12, behind: true, spin: 0 };
    }
    var e = 1 - (1 - f) * (1 - f);
    var arc = s.kind === 'chip' || s.chip ? 160 : 40;
    return { x: sp.x + (tx - sp.x) * e, y: sp.y + (ty - sp.y) * e - M.sin(f * M.PI) * arc, r: 26 - 13 * f, behind: f > 0.9, spin: f * 20, fire: s.kind === 'fire' };
  }
  function drawBall(b) { A.shadow(g, b.x, M.max(b.y + b.r, b.y + 4), b.r); A.ball(g, b.x, b.y, b.r, b.spin || time * 0.3, b.fire); }
  function keeperPose(shooting, ph) {
    var base = { x: A.gx(0), y: A.gy(0) + 2, pose: { k: 0 } };
    if (!G) return base;
    var sad = ph === 'result' && G.last && G.last.type === 'goal' ? { sad: true } : null;
    var s = G.shot;
    if (s && (ph === 'flight' || ph === 'result')) {
      // a shot at the computer's keeper (or a two-player pick): it dives where it chose
      var f = ph === 'flight' ? M.min(1, M.max(0, (G.t - 0.12) / M.max(0.2, s.T - 0.12))) : 1;
      var kx = s.keeper.x, ky = s.keeper.y;
      base.x = A.gx(kx * f * 0.7);
      base.pose = { k: f * M.min(1, M.abs(kx) * 1.4 + 0.2), dive: kx < -0.2 ? -1 : kx > 0.2 ? 1 : 0, high: ky > 0.6, hx: A.gx(kx * f), hy: A.gy(0.35 + (ky - 0.35) * f), mood: sad };
      return base;
    }
    if (shooting || ph === 'pick' || ph === 'intro') { base.x = A.gx(M.sin(time * 2) * 0.06); return base; }
    // your keeper: the gloves follow your aim; a dive throws the body there
    var gx = G.glove.x, gy = G.glove.y;
    var diving = G.dive >= 0 ? M.min(1, G.dive / 0.18) : 0;
    base.x = A.gx(gx * (0.25 + diving * 0.45));
    base.pose = { k: diving * M.min(1, M.abs(gx) + 0.3), dive: gx < -0.2 ? -1 : gx > 0.2 ? 1 : 0, high: gy > 0.6, hx: A.gx(gx), hy: A.gy(gy), mood: sad };
    return base;
  }
  function duoMarks() {
    var d = G.duo;
    g.font = '900 26px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    // only locked / thinking signs, never the picks themselves
    var p1 = G.role === 'shoot' ? d.sl : d.kl, p2 = G.role === 'shoot' ? d.kl : d.sl;
    [[p1, 'اللاعب 1', 300], [p2, 'اللاعب 2', 980]].forEach(function (x) {
      g.fillStyle = x[0] ? '#3ddc84' : '#ffffff'; g.strokeStyle = '#1b1640'; g.lineWidth = 6;
      var txt = x[1] + (x[0] ? ' ✔ جاهز' : ' يفكّر…');
      g.strokeText(txt, x[2], 470); g.fillText(txt, x[2], 470);
    });
  }

  /* ------------------------------------------------------------ pause and buttons */
  function pause() { if (screen !== 'play') return; setScreen('pause'); say('استراحة'); }
  function resume() { if (screen !== 'pause') return; Kit.keys.reset(); setScreen('play'); }
  function again() { if (!G) return start('cup', save.unlocked); start(G.mode, G.ti); }
  function toMenu() { if (open) { Kit.stats.end('quit'); open = false; } G = null; setScreen('title'); }
  function playNext() {
    // the next team without stars, or the final again
    var i = save.unlocked;
    start('cup', i);
  }
  function on(id, fn) { $(id).addEventListener('click', function (e) { if (J) J.tap(); fn(e); if (e.detail > 0 && e.currentTarget.blur) e.currentTarget.blur(); }); }
  on('btnPlay', playNext);
  on('btnCup', function () { setScreen('cup'); });
  on('btnCupBack', function () { setScreen('title'); });
  on('btnStriker', function () { start('striker', 0); });
  on('btnDuo', function () { start('duo', 0); });
  on('btnShop', function () { setScreen('shop'); });
  on('btnShopBack', function () { setScreen('title'); });
  on('btnPause', pause);
  on('btnResume', resume);
  on('btnRestart', again);
  on('btnMenu', toMenu);
  on('btnOMenu', toMenu);
  on('btnAgain', again);
  on('btnNext', function () { start('cup', G.ti + 1); });
  on('btnChip', function () { if (G) kickNow('chip'); });
  on('btnFire', function () { if (G) kickNow('fire'); });
  $('cupList').addEventListener('click', function (e) {
    var b = e.target.closest('.team'); if (!b) return;
    var i = +b.dataset.i;
    if (i > save.unlocked) { if (J) J.error(); return; }
    start('cup', i);
  });
  $('gloveList').addEventListener('click', function (e) {
    var b = e.target.closest('.gl'); if (!b) return;
    if (PC.buyGlove(save, b.dataset.id)) { if (J) J.select(); persist(); $('shopMsg').textContent = '✔ ' + PC.GLOVES.filter(function (x) { return x.id === b.dataset.id; })[0].name; }
    else { if (J) J.error(); $('shopMsg').textContent = 'تحتاج عملات أكثر. العب مباريات الكأس لتربحها!'; }
    paintShop();
  });
  Kit.lifecycle({ pause: pause, reset: function () { mouse.moved = false; } });

  Kit.loop(update, render, { paused: function () { return screen === 'pause'; } });
  setScreen('title');
  window.__game = {
    get state() {
      return {
        screen: screen, mode: G ? G.mode : null, phase: G ? G.phase : null, turnRole: G ? G.role : null,
        time: G ? +G.time.toFixed(2) : 0, shots: G ? G.shots : 0, actions: G ? G.actions : 0, score: G ? G.score : 0, 
        you: G ? PC.goals(G.m.you) : 0, them: G ? PC.goals(G.m.them) : 0, kicks: G ? [G.m.you.length, G.m.them.length] : [0, 0], done: G ? G.m.done : false, winner: G ? G.m.winner : null,
        fire: G ? G.fire : 0, streak: G ? G.streak : 0, lives: G ? G.lives : 0, aim: G ? { x: +G.aim.x.toFixed(3), y: +G.aim.y.toFixed(3) } : null,
        glove: G ? { x: +G.glove.x.toFixed(3), y: +G.glove.y.toFixed(3) } : null, last: G && G.last ? G.last.type : null, golden: !!(G && G.last && G.last.golden), dive: G ? +G.dive.toFixed(2) : -1,
        kick: G && G.kick ? { x: G.kick.x, y: G.kick.y, T: G.kick.T } : null
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    ring: function () { return G ? PC.ring(G.ringT, G.mode === 'striker' ? PC.endless(G.streak).ring : 1 + G.ti * 0.08) : 0; },
    // test hooks: wait for a perfect ring, aim, or put the gloves on the kick
    perfectSoon: function () { if (G) { var sp = G.mode === 'striker' ? PC.endless(G.streak).ring : 1 + G.ti * 0.08; G.ringT = (1 - 0.18) * PC.RING / sp; } },
    setAim: function (x, y) { if (G) { G.aim.x = x; G.aim.y = y; G.aimMoved = true; mouse.moved = false; } },
    gloveToKick: function () { if (G && G.kick) { G.glove.x = G.kick.x; G.glove.y = G.kick.y; mouse.moved = false; } },
    gloveTo: function (x, y) { if (G) { G.glove.x = x; G.glove.y = y; mouse.moved = false; } },
    keep: function (v) { if (G) G.team.keep = v; },
    give: function (n) { save.coins += n; persist(); }
  };
  Kit.ready();
})();

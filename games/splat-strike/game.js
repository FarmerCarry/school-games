/* ضربة الطلاء — the page: the title with a live paint fight behind it, the locker, settings, a
 * match (mouse look with pointer lock, or drag-to-look where the browser has none; keys; the HUD;
 * the Tab scoreboard), the results with coins and levels, saving, and window.__game for tests.
 * The rules live in engine.js and the 3D view in art.js. */
(function () {
  'use strict';
  var SP = window.SP, J = Kit.juice, M = Math, clamp = SP.clamp;
  function $(id) { return document.getElementById(id); }
  var canvas = $('gl');
  Kit.muteButton().setAttribute('aria-label', 'الصوت: تشغيل / إيقاف');

  /* ------------------------------------------------------------ save and difficulty */
  var store = Kit.store('splat-strike');
  var save = SP.loadSave(store.get('data', null));
  var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() { if (store.set('data', save) === false) { saveUI.failed(); return false; } saveUI.saved(); return true; }
  // How sharp the bots are follows how the last matches went (a podium place counts as doing well).
  var dda = Kit.dda('splat-strike', { start: 0.35, tiers: 5, target: 0.6 });
  function skillNow() { return 0.08 + dda.level * 0.8; }
  var calm = Kit.motion.reduced();
  Kit.motion.onChange(function (r) { calm = r; });
  function colorOf(id) { for (var i = 0; i < SP.COLORS.length; i++) if (SP.COLORS[i].id === id) return SP.COLORS[i]; return SP.COLORS[0]; }
  function fmt(n) { return String(M.max(0, M.round(n))); }

  /* ------------------------------------------------------------ screens */
  var UI = { state: 'boot', paused: false, back: 'title' };
  var screens = ['title', 'locker', 'settings', 'howto', 'pause', 'over'];
  function show(id) { for (var i = 0; i < screens.length; i++) $(screens[i]).hidden = screens[i] !== id; }
  var hud = $('hud'), pauseBtn = $('pauseBtn'), setEl = $('settings');

  var W = null, demo = true, demoT = 0, matchSeed = (Date.now() % 9973) | 0;
  var countdown = 0, lastCount = 0, overT = 0, overAt = 0, resultsShown = false, reward = null, tutDone = !save.coach;
  var hook = { fire: false, throwP: false };
  var perf = { frames: 0 };

  /* ------------------------------------------------------------ pointer lock */
  // While locked the mouse turns you and a click fires. A refused lock, or a browser without one,
  // falls back to drag-to-look: hold the button and move to look around (and paint as you go).
  var lock = { on: false, drag: !canvas.requestPointerLock, releasing: false, since: 0 };
  function requestLock() {
    if (lock.on || !canvas.requestPointerLock) { if (!canvas.requestPointerLock) lock.drag = true; return; }
    var p;
    try { p = canvas.requestPointerLock(); } catch (e) { lockFailed(); return; }
    if (p && typeof p.then === 'function') p.then(null, lockFailed);
  }
  function lockFailed() {
    if (lock.on) return;
    lock.drag = true;
    if (UI.state === 'play' && !UI.paused && W && !W.over) hint('اسحب بالفأرة لتنظر حولك، وانقر لتطلق الطلاء', 4);
  }
  function releaseLock() {
    if (document.pointerLockElement) { lock.releasing = true; try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
  }
  document.addEventListener('pointerlockchange', function () {
    lock.on = document.pointerLockElement === canvas;
    if (lock.on) { lock.drag = false; lock.since = performance.now(); return; }
    mouse.left = false;
    if (!lock.releasing && UI.state === 'play' && !UI.paused && W && !W.over) pause();
    lock.releasing = false;
  });
  document.addEventListener('pointerlockerror', lockFailed);

  /* ------------------------------------------------------------ mouse */
  var mouse = { left: false, throwP: false };
  function surfaceFocused() { return document.activeElement === canvas || document.activeElement === document.body; }
  function look(dx, dy) {
    var p = W && W.player;
    if (!p || demo || !p.alive || UI.state !== 'play' || UI.paused) return;
    var m = M.max(M.abs(dx), M.abs(dy));
    if (m > 300 && performance.now() - lock.since < 150) return;   // the odd jump some browsers report right after locking
    if (m > 600) { dx = dx * 600 / m; dy = dy * 600 / m; }
    var s = save.set.sens * 0.0024;
    p.yaw = SP.wrap(p.yaw - dx * s);
    p.pitch = clamp(p.pitch - dy * s * (save.set.inv ? -1 : 1), -1.35, 1.35);
  }
  window.addEventListener('mousemove', function (e) {
    if (UI.state !== 'play' || UI.paused) return;
    if (lock.on || (lock.drag && e.buttons)) look(e.movementX || 0, e.movementY || 0);
  });
  canvas.addEventListener('mousedown', function (e) {
    if (UI.state !== 'play' || UI.paused) return;
    canvas.focus({ preventScroll: true });
    if (!lock.on && canvas.requestPointerLock) {
      requestLock();
      if (!lock.drag) return;   // this click only grabs the mouse
    }
    if (e.button === 0) mouse.left = true;
    else if (e.button === 2) mouse.throwP = true;
  });
  window.addEventListener('mouseup', function (e) { if (e.button === 0) mouse.left = false; });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ------------------------------------------------------------ the 3D view */
  var ready3D = false, pace = null, stillDrawn = false, lastR = performance.now(), orbitT = 0, shakeT = 0, dollT = 0;
  function layout() {
    if (!ready3D) return;
    SP.art.resize(window.innerWidth, window.innerHeight, save.set.fov);
    stillDrawn = false;
  }
  window.addEventListener('resize', layout);
  document.addEventListener('visibilitychange', function () { stillDrawn = false; });

  /* ------------------------------------------------------------ the demo behind the title */
  var demoMap = -1;
  function newDemo(map) {
    demoMap = map == null ? save.map : map;
    W = SP.create({ map: demoMap, mode: 'ffa', seed: 7 + demoMap + (matchSeed % 5), skill: 0.55, me: { name: 'أنت', color: colorOf(save.color).c, hat: save.hat } });
    SP.autopilot(W.player, true);
    demo = true; demoT = 0;
    SP.art.firstPerson = false;
    if (ready3D) SP.art.build(W);
  }
  function demoStep(dt) {
    if (!W) return;
    if (W.over) { demoT += dt; if (demoT > 2) newDemo(demoMap); return; }
    SP.step(W, dt);
    for (var i = 0; i < W.ev.length; i++) {
      var e = W.ev[i];
      if (e.type === 'paint') SP.art.paint(e.x, e.y, e.z, e.n, e.color, e.big);
      else if (e.type === 'hit' && !calm) SP.art.burst(e.x, e.y, e.z, e.by.color, 6, 3);
      else if (e.type === 'splat') { SP.art.paint(e.x, 0, e.z, [0, 1, 0], e.by ? e.by.color : e.e.color, 2.2); if (!calm) SP.art.burst(e.x, e.y, e.z, e.e.color, 14, 5); }
    }
    W.ev.length = 0;
  }

  /* ------------------------------------------------------------ a match */
  function startMatch(o) {
    o = o || {};
    if (!ready3D) return;
    var col = colorOf(save.color);
    W = SP.create({ map: save.map, mode: save.mode, seed: o.seed != null ? o.seed : ++matchSeed, skill: skillNow(),
      me: { name: 'أنت', color: save.mode === 'team' ? SP.TEAMS[0].color : col.c, hat: save.hat } });
    W.rainbow = save.mode !== 'team' && !!col.rainbow;
    // a bubble keeps you safe at the start until you move or fire (bots leave you alone meanwhile)
    W.player.shield = 8; W.player.startShield = true;
    demo = false;
    SP.art.firstPerson = true;
    SP.art.build(W);
    countdown = o.skipCountdown ? 0 : 3; lastCount = 0;
    overT = 0; resultsShown = false; reward = null;
    UI.state = 'play'; UI.paused = false;
    show(null); hud.hidden = false; pauseBtn.hidden = false;
    mouse.left = false; hook.fire = false;
    hudReset();
    Kit.track.tier(dda.tier);
    Kit.stats.round(W.mode + ':' + W.map.def.id);
    coach = tutDone ? -1 : 0; coachT = 0.4;
    if (!tutDone) Kit.stats.tutorial('start');
    canvas.focus({ preventScroll: true });
    requestLock();
    stillDrawn = false;
    if (countdown) showCount(3);
  }
  function pause() {
    if (UI.state !== 'play' || UI.paused) return;
    UI.paused = true; stillDrawn = false;
    mouse.left = false; hook.fire = false;
    releaseLock();
    UI.back = 'pause';
    show('pause');
    $('board').hidden = true;
  }
  function resume() {
    if (!UI.paused) return;
    UI.paused = false; stillDrawn = false;
    show(null);
    canvas.focus({ preventScroll: true });
    requestLock();
  }
  function goTitle() {
    if (UI.state === 'play' && W && !demo && !W.over) Kit.stats.end('quit', W.player.kills);
    releaseLock();
    UI.state = 'title'; UI.paused = false; UI.back = 'title';
    hud.hidden = true; pauseBtn.hidden = true;
    newDemo();
    show('title'); refreshTitle();
    stillDrawn = false;
  }

  /* ------------------------------------------------------------ playing */
  function readInput(dt) {
    var p = W.player, K = Kit.keys, inp = p.input;
    if (!p.alive || W.over) { inp.mx = inp.mz = 0; inp.fire = inp.jump = inp.throwing = false; mouse.throwP = hook.throwP = false; return; }
    inp.mz = (K.down('KeyW') || K.down('ArrowUp') ? 1 : 0) - (K.down('KeyS') || K.down('ArrowDown') ? 1 : 0);
    inp.mx = (K.down('KeyD') ? 1 : 0) - (K.down('KeyA') ? 1 : 0);
    var turn = (K.down('ArrowLeft') ? 1 : 0) - (K.down('ArrowRight') ? 1 : 0);
    if (turn) { p.yaw = SP.wrap(p.yaw + turn * 2.4 * dt); p.pitch *= 1 - M.min(1, dt * 2); }
    inp.jump = K.down('Space');
    inp.fire = mouse.left || K.down('KeyF') || hook.fire;
    inp.throwing = mouse.throwP || K.pressed('KeyG') || K.pressed('KeyE') || hook.throwP;
    mouse.throwP = hook.throwP = false;
    if (p.startShield && (inp.mx || inp.mz || inp.jump || inp.fire || inp.throwing || turn)) { p.startShield = false; p.shield = M.min(p.shield, 0.5); }
  }
  function playStep(dt) {
    if (countdown > 0) {
      countdown -= dt;
      var n = M.max(0, M.ceil(countdown));
      if (n !== lastCount) { lastCount = n; showCount(n); J.countdown(n); }
      return;
    }
    readInput(dt);
    SP.step(W, dt);
    if (W.rainbow) W.player.color = 'hsl(' + ((W.t * 80) % 360 | 0) + ',90%,60%)';
    events();
    if (W.over) { overT += dt; if (overT > 2.2 && !resultsShown) showResults(); }
    hudStep(dt);
  }

  /* ------------------------------------------------------------ what happened this frame */
  var streak = 0;
  function near(x, z) { var p = W.player; return M.max(0, 1 - M.hypot(x - p.x, z - p.z) / 22); }
  function events() {
    var p = W.player, A = SP.art;
    for (var i = 0; i < W.ev.length; i++) {
      var e = W.ev[i], v;
      switch (e.type) {
        case 'fire':
          if (e.e === p) { A.kick = 1; Kit.audio.noise({ dur: 0.07, vol: 0.12, filter: 1400 }); Kit.audio.tone({ freq: 520, to: 260, dur: 0.06, vol: 0.05, type: 'sine' }); }
          else if ((v = near(e.e.x, e.e.z)) > 0.2) Kit.audio.noise({ dur: 0.05, vol: 0.05 * v, filter: 900 });
          break;
        case 'lob':
          if (e.e === p) J.whoosh(0.4);
          break;
        case 'hit':
          if (!calm) A.burst(e.x, e.y, e.z, e.by.color, e.by === p ? 10 : 6, 3.5);
          if (e.by === p) { hitMark(false); Kit.track.hit(); Kit.audio.tone({ freq: 880, to: 1320, dur: 0.07, vol: 0.09, type: 'triangle' }); }
          if (e.e === p) { gotHit(e.by); }
          break;
        case 'splat':
          A.paint(e.x, 0, e.z, [0, 1, 0], e.by ? e.by.color : e.e.color, 2.4);
          A.burst(e.x, e.y, e.z, e.e.color, calm ? 6 : 22, 6);
          feed(e.by, e.e);
          if (e.by === p && e.e !== p) {
            streak = p.streak;
            hitMark(true);
            J.streak(M.min(8, streak));
            callout(streak >= 5 ? 'لا أحد يوقفك! ' + streak + ' متتالية' : streak === 4 ? 'رباعية!' : streak === 3 ? 'ثلاثية!' : streak === 2 ? 'ضربتان متتاليتان!' : 'لطّخت ' + e.e.name + '!', e.e.color);
            if (!tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
            if (coach === 0) coach = 1;
          } else if (e.e === p) {
            Kit.track.miss();
            J.fail();
            showDead(e.by);
          } else if ((v = near(e.x, e.z)) > 0.1) J.pop(0.6 * v);
          break;
        case 'pop':
          if (!calm) A.burst(e.x, e.y + 0.3, e.z, e.color, 18, 6);
          if ((v = near(e.x, e.z)) > 0.05) J.impact(0.5 * v);
          break;
        case 'paint':
          A.paint(e.x, e.y, e.z, e.n, e.color, e.big);
          break;
        case 'jump': if (e.e === p) J.jump(0.4); break;
        case 'land': if (e.e === p) J.land(0.4); break;
        case 'item':
          if (e.e === p) { J.coin(3); callout(e.item === 'heal' ? 'نظيف من جديد!' : e.item === 'balloons' ? '+2 بالون' : SP.ITEMS[e.item].name + '!', '#ffd23f'); }
          break;
        case 'powerEnd': if (e.e === p) hint('انتهت القوة', 1.5); break;
        case 'spawn': if (e.e === p) { $('dead').hidden = true; } break;
        case 'over': matchOver(); break;
      }
    }
    W.ev.length = 0;
  }
  function matchOver() {
    var p = W.player, r = W.result;
    reward = SP.reward(save, W);
    if (!tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
    save.coach = false;
    persist();
    dda.result(W.mode === 'team' ? (r === 'win' ? 1 : r === 'draw' ? 0.5 : 0) : [1, 0.85, 0.7, 0.35, 0.15, 0][W.place - 1] || 0);
    Kit.track.tier(dda.tier);
    Kit.stats.end(r, p.kills);
    $('dead').hidden = true;
    callout('انتهت المباراة!', '#fff', 2.2);
    if (r === 'win') J.levelUp(); else if (r === 'lose') J.fail();
  }

  /* ------------------------------------------------------------ HUD */
  var hudC = {}, feedList = [], calloutT = 0, hintT = 0, hitT = 0, boardT = 0, dripA = 0, dmgT = 9, dmgFrom = null, coach = -1, coachT = 0;
  function hudReset() {
    hudC = {}; feedList = []; $('feed').innerHTML = ''; $('callout').className = ''; $('hint').className = '';
    $('dead').hidden = true; $('board').hidden = true; $('drips').innerHTML = ''; dripA = 0; dmgT = 9; streak = 0; calloutT = hintT = 0;
    $('count').className = '';
    hudStep(0);
  }
  function setText(id, v) { if (hudC[id] !== v) { hudC[id] = v; $(id).textContent = v; } }
  function showCount(n) {
    var c = $('count');
    c.textContent = n > 0 ? n : 'انطلق!';
    c.className = ''; void c.offsetWidth; c.className = 'on';
    if (n === 0) setTimeout(function () { if (c.textContent === 'انطلق!') c.className = ''; }, 700);
  }
  function callout(text, color, t) {
    var c = $('callout');
    c.textContent = text; c.style.color = color || '#fff';
    c.className = ''; void c.offsetWidth; c.className = 'on';
    calloutT = t || 1.6;
  }
  function hint(text, t) { var h = $('hint'); h.textContent = text; h.className = 'on'; hintT = t || 3; }
  function hitMark(big) { var h = $('hitmark'); h.className = ''; void h.offsetWidth; h.className = big ? 'on big' : 'on'; hitT = big ? 0.4 : 0.2; }
  function feed(by, victim) {
    var el = document.createElement('div');
    var who = function (e) { return '<b style="color:' + (e.player ? '#fff' : e.color) + '">' + e.name + '</b>'; };
    el.innerHTML = by && by !== victim ? who(by) + ' <span class="fx">💥</span> ' + who(victim) : who(victim) + ' تلطّخ';
    if ((by && by.player) || victim.player) el.className = 'mine';
    $('feed').appendChild(el);
    feedList.push({ el: el, t: 4 });
    if (feedList.length > 4) { var o = feedList.shift(); o.el.remove(); }
  }
  function gotHit(by) {
    shakeT = calm ? 0 : 0.25;
    Kit.audio.noise({ dur: 0.12, vol: 0.14, filter: 700 });
    if (by) { dmgFrom = { x: by.x, z: by.z }; dmgT = 0; }
    // paint drips on the screen in the colour that hit you
    var d = $('drips');
    if (d.children.length > 5) d.removeChild(d.firstChild);
    var b = document.createElement('i'), r = 50 + M.random() * 70, c = by ? by.color : '#f4a', sh = [];
    // a blob with drops around it and one drip running down
    for (var k = 0; k < 6; k++) { var a = k + M.random(), dd = r * (0.55 + M.random() * 0.35); sh.push((M.cos(a) * dd).toFixed(0) + 'px ' + (M.sin(a) * dd).toFixed(0) + 'px 0 -' + (r * (0.28 + M.random() * 0.12)).toFixed(0) + 'px ' + c); }
    sh.push('0 ' + (r * 0.7).toFixed(0) + 'px 0 -' + (r * 0.36).toFixed(0) + 'px ' + c);
    b.style.cssText = 'width:' + r + 'px;height:' + r + 'px;left:' + (5 + M.random() * 85) + '%;top:' + (5 + M.random() * 70) + '%;background:' + c + ';box-shadow:' + sh.join(',');
    d.appendChild(b);
    dripA = 1;
  }
  function showDead(by) {
    $('dead').hidden = false;
    $('deadBy').innerHTML = by && !by.player ? 'لطّخك <b style="color:' + by.color + '">' + by.name + '</b>' : '';
    killer = by;
  }
  var killer = null;
  function onTarget() {
    var p = W.player;
    if (!p.alive) return false;
    var ex = p.x, ey = p.y + SP.EYE, ez = p.z;
    for (var i = 0; i < W.ents.length; i++) {
      var o = W.ents[i];
      if (!o.alive || !SP.enemies(p, o)) continue;
      var dx = o.x - ex, dz = o.z - ez, dist = M.hypot(dx, dz);
      if (dist > 30 || dist < 0.3) continue;
      var yawErr = M.abs(SP.wrap(M.atan2(-dx, -dz) - p.yaw)), pitchErr = M.abs(M.atan2(o.y + 0.9 - ey, dist) - p.pitch);
      if (yawErr < M.max(0.08, M.atan(0.55 / dist)) && pitchErr < M.max(0.25, M.atan(1 / dist)) && SP.see(W, [ex, ey, ez], [o.x, o.y + 1, o.z])) return true;
    }
    return false;
  }
  var COACH = ['حرّك الفأرة لتصوّب، وانقر لتطلق الطلاء على الآخرين', 'جرّب بالون الطلاء: اضغط G أو الزر الأيمن', 'اضغط Tab لترى الترتيب'];
  function hudStep(dt) {
    var p = W.player;
    // time and score
    var left = M.max(0, W.time - W.t), sec = M.ceil(left);
    setText('timer', M.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2));
    if (hudC.low !== (left < 15)) { hudC.low = left < 15; $('timer').classList.toggle('low', left < 15); }
    var sb;
    if (W.mode === 'team') sb = '<span class="tm pink">' + W.team[0] + '</span><span class="vs">' + W.target + '</span><span class="tm blue">' + W.team[1] + '</span>';
    else {
      var rk = SP.ranking(W), lead = rk[0] === p ? rk[1] : rk[0];
      sb = '<span class="me">أنت <b>' + p.kills + '</b></span><span class="pl">المركز ' + (rk.indexOf(p) + 1) + '</span><span class="ld" style="--c:' + lead.color + '">' + lead.name + ' <b>' + lead.kills + '</b></span><span class="tg">الهدف ' + W.target + '</span>';
    }
    if (hudC.sb !== sb) { hudC.sb = sb; $('scorebar').innerHTML = sb; }
    // paint meter, balloons, power
    var hp = M.max(0, M.round(p.hp));
    setText('hpNum', hp);
    if (hudC.hpw !== hp) { hudC.hpw = hp; $('hpBar').style.width = hp + '%'; $('hpbox').classList.toggle('low', hp < 40); }
    setText('balN', p.balloons);
    var sh = p.alive && p.shield > 0;
    if (hudC.sh !== sh) { hudC.sh = sh; hud.classList.toggle('shield', sh); }
    var pw = p.power ? SP.ITEMS[p.power].name : '';
    if (hudC.pw !== pw) { hudC.pw = pw; $('powerBox').hidden = !pw; $('powName').textContent = pw; }
    if (pw) setText('powT', M.ceil(p.powerT));
    if (!p.alive) setText('deadN', M.max(1, M.ceil(p.dead)));
    // crosshair, hit marker, callouts, feed
    var on = onTarget();
    if (hudC.on !== on) { hudC.on = on; $('xhair').classList.toggle('on', on); }
    if (hitT > 0 && (hitT -= dt) <= 0) $('hitmark').className = '';
    if (calloutT > 0 && (calloutT -= dt) <= 0) $('callout').className = '';
    if (hintT > 0 && (hintT -= dt) <= 0) $('hint').className = '';
    for (var i = feedList.length - 1; i >= 0; i--) if ((feedList[i].t -= dt) <= 0) { feedList[i].el.remove(); feedList.splice(i, 1); }
    if (dripA > 0) { dripA = M.max(0, dripA - dt * 0.6); $('drips').style.opacity = M.min(1, dripA / 0.5).toFixed(2); if (!dripA) $('drips').innerHTML = ''; }
    // where the last hit came from
    var dm = $('dmg');
    if (dmgT < 1.2) {
      dmgT += dt; hudC.dm = 1;
      var ang = M.atan2(-(dmgFrom.x - p.x), -(dmgFrom.z - p.z)) - p.yaw;
      dm.style.transform = 'rotate(' + (-ang * 180 / M.PI).toFixed(0) + 'deg)';
      dm.style.opacity = M.max(0, 1 - dmgT / 1.2).toFixed(2);
    } else if (hudC.dm) { hudC.dm = 0; dm.style.opacity = 0; }
    // the first match: a few tips, one at a time
    if (coach >= 0 && !W.over && (coachT -= dt) <= 0) {
      if (coach < COACH.length) { hint(COACH[coach], 6); coach++; coachT = 14; } else coach = -1;
    }
    // the scoreboard while Tab is held; it also shows while the match ends
    var tab = Kit.keys.down('Tab') && surfaceFocused() && !Kit.keys.anyDown(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight']);
    var showB = !UI.paused && (tab || (W.over && overT > 0.9));
    var bd = $('board');
    if (showB === bd.hidden) bd.hidden = !showB;
    if (showB) { if ((boardT -= dt) <= 0) { boardT = 0.3; bd.innerHTML = boardHTML(); } } else boardT = 0;
  }
  function boardHTML() {
    var rk = SP.ranking(W), h = '<h3>' + (W.mode === 'team' ? '<span class="pink">' + W.team[0] + '</span> : <span class="blue">' + W.team[1] + '</span>' : 'الترتيب') + '</h3><table><tr><th></th><th>اللاعب</th><th>لطّخ</th><th>تلطّخ</th></tr>';
    rk.forEach(function (e, i) {
      h += '<tr' + (e.player ? ' class="me"' : '') + '><td>' + (i + 1) + '</td><td><i class="dot" style="background:' + (e.player && W.rainbow ? '#ff4fa3' : e.color) + '"></i>' + e.name + '</td><td>' + e.kills + '</td><td>' + e.deaths + '</td></tr>';
    });
    return h + '</table>';
  }

  /* ------------------------------------------------------------ results */
  var coinAnim = null;
  function showResults() {
    resultsShown = true;
    UI.state = 'over'; overAt = performance.now(); orbitT = 0;
    releaseLock();
    hud.hidden = true; pauseBtn.hidden = true;
    show('over');
    var p = W.player, r = W.result, place = W.place, t, sub;
    if (W.mode === 'team') {
      t = r === 'win' ? '🏆 فاز فريقك!' : r === 'draw' ? '🤝 تعادل!' : 'فاز الفريق الأزرق';
      sub = W.team[0] + ' : ' + W.team[1];
    } else {
      t = place === 1 ? '🏆 المركز الأول!' : place <= 3 ? (place === 2 ? '🥈' : '🥉') + ' على المنصة! المركز ' + (place === 2 ? 'الثاني' : 'الثالث') : 'المركز ' + place;
      sub = place <= 3 ? 'أحسنت!' : 'كن من أول ثلاثة لتفوز. حاول مرة أخرى!';
    }
    $('oTitle').textContent = t;
    $('oTitle').className = r === 'win' ? 'win' : '';
    $('oSub').textContent = sub + ' · لطّخت ' + p.kills + ' · تلطّخت ' + p.deaths + (p.best > 1 ? ' · أطول سلسلة ' + p.best : '');
    $('oBest').hidden = !(reward && reward.record);
    var rk = SP.ranking(W).slice(0, W.mode === 'team' ? 8 : 6);
    $('oList').innerHTML = rk.map(function (e) {
      return '<li' + (e.player ? ' class="me"' : '') + '><i class="dot" style="background:' + (e.player && W.rainbow ? '#ff4fa3' : e.color) + '"></i><span>' + e.name + '</span><b>' + e.kills + '</b></li>';
    }).join('');
    var rw = reward || { coins: 0, xp: 0, levels: 0 };
    $('oCoins').textContent = '+0';
    coinAnim = { t: 0, to: rw.coins, shown: 0 };
    $('oLevel').textContent = save.level;
    $('oXp').style.width = M.round(save.xp / SP.xpNeed(save.level) * 100) + '%';
    $('oXpT').textContent = '\u2066+' + rw.xp + '\u2069 خبرة';
    $('oLevelUp').hidden = !rw.levels;
    if (rw.levels) { $('oLevelUp').textContent = '⬆ وصلت إلى المستوى ' + save.level + '!'; J.levelUp(); }
    canvas.focus({ preventScroll: true });   // Enter, Space or R play again; Tab reaches the buttons
  }

  /* ------------------------------------------------------------ title, locker, settings */
  function refreshTitle() {
    $('tCoins').textContent = save.coins;
    $('tLevel').textContent = save.level;
    $('tXp').style.width = M.round(save.xp / SP.xpNeed(save.level) * 100) + '%';
    [].forEach.call($('modeSeg').children, function (b) { b.classList.toggle('on', b.getAttribute('data-v') === save.mode); b.setAttribute('aria-pressed', b.getAttribute('data-v') === save.mode); });
    [].forEach.call($('mapSeg').children, function (b) { var on = +b.getAttribute('data-v') === save.map; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('records').textContent = save.matches ? 'أفضل مباراة: ' + save.bestSplats + ' لطخات · أطول سلسلة: ' + save.bestStreak + ' · مرات الفوز: ' + save.wins : '';
    refreshDoll();
  }
  var MAP_ICON = ['🛝', '⛄', '🏭'];
  $('mapSeg').innerHTML = SP.MAPS.map(function (m, i) { return '<button type="button" data-v="' + i + '" style="--sky:' + m.sky + ';--floor:' + m.floor + '"><span class="mi">' + MAP_ICON[i] + '</span>' + m.name + '</button>'; }).join('');
  $('mapSeg').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    save.map = +b.getAttribute('data-v'); persist(); J.select();
    if (UI.state === 'title') newDemo();
    refreshTitle();
  });
  $('modeSeg').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    save.mode = b.getAttribute('data-v') === 'team' ? 'team' : 'ffa'; persist(); J.select(); refreshTitle();
  });
  $('playBtn').addEventListener('click', function () { J.tap(); startMatch(); });
  // a key or click still going from the match does not skip the results
  $('againBtn').addEventListener('click', function () { if (performance.now() - overAt > 600) startMatch(); });
  $('oMenuBtn').addEventListener('click', function () { J.back(); goTitle(); });
  $('resumeBtn').addEventListener('click', function () { resume(); });
  $('restartBtn').addEventListener('click', function () { startMatch(); });
  $('pMenuBtn').addEventListener('click', function () { goTitle(); });
  pauseBtn.addEventListener('click', function () { if (UI.paused) resume(); else pause(); });
  $('howBtn').addEventListener('click', function () { UI.state = 'howto'; show('howto'); $('hBack').focus({ preventScroll: true }); });
  $('hBack').addEventListener('click', function () { UI.state = 'title'; show('title'); refreshTitle(); });

  // the locker: a click on something locked tries it on, another click buys it
  var lTab = 'colors', tried = null;
  var HAT_ICON = { none: '🚫', cap: '🧢', crown: '👑', horns: '🐮', bow: '🎀', chef: '🍳', propeller: '🚁' };
  function openLocker() { UI.state = 'locker'; tried = null; show('locker'); renderLocker(); refreshDoll(); }
  function renderLocker() {
    var colors = lTab === 'colors', list = colors ? SP.COLORS : SP.HATS, own = colors ? save.ownC : save.ownH, cur = colors ? save.color : save.hat;
    $('lGrid').innerHTML = list.map(function (it) {
      var owned = own.indexOf(it.id) >= 0, sel = tried ? tried === it.id : cur === it.id;
      var face = colors ? '<span class="sw' + (it.rainbow ? ' rb' : '') + '" style="background:' + it.c + '"></span>' : '<span class="hat">' + HAT_ICON[it.id] + '</span>';
      return '<button type="button" class="card' + (owned ? '' : ' locked') + (sel ? ' sel' : '') + '" data-id="' + it.id + '">' + face + '<span class="nm">' + it.name + '</span>' +
        (owned ? (cur === it.id ? '<span class="tag">✓ ترتديه</span>' : '') : '<span class="price"><span class="coin"></span>' + it.cost + '</span>') + '</button>';
    }).join('');
    $('lCoins').textContent = save.coins;
    [].forEach.call($('lTabs').children, function (b) { b.classList.toggle('on', b.getAttribute('data-t') === lTab); });
  }
  $('lTabs').addEventListener('click', function (e) { var b = e.target.closest('.tab'); if (!b) return; lTab = b.getAttribute('data-t'); tried = null; J.tap(); renderLocker(); refreshDoll(); });
  $('lGrid').addEventListener('click', function (e) {
    var c = e.target.closest('.card');
    if (!c || e.detail > 1) return;   // the second click of a double-click only tries on
    var colors = lTab === 'colors', id = c.getAttribute('data-id'), own = colors ? save.ownC : save.ownH, list = colors ? SP.COLORS : SP.HATS, it = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) it = list[i];
    if (!it) return;
    var tip = $('lTip');
    if (own.indexOf(id) >= 0) { tried = null; if (colors) save.color = id; else save.hat = id; persist(); J.select(); tip.textContent = 'ترتدي الآن: ' + it.name; }
    else if (tried === id) {
      if (save.coins >= it.cost) {
        save.coins -= it.cost; own.push(id); if (colors) save.color = id; else save.hat = id; tried = null; persist();
        J.coin(5); tip.textContent = 'اشتريت ' + it.name + '!';
      } else { J.error(); tip.textContent = 'تحتاج ' + (it.cost - save.coins) + ' عملة أخرى. العب مباراة لتربحها!'; }
    } else { tried = id; J.tap(); tip.textContent = 'هذا ' + it.name + '. انقر مرة أخرى لتشتريه بـ ' + it.cost + ' عملة.'; }
    renderLocker(); refreshDoll();
  });
  $('lockerBtn').addEventListener('click', function () { J.tap(); openLocker(); });
  $('lBack').addEventListener('click', function () { J.back(); tried = null; UI.state = 'title'; show('title'); refreshTitle(); });
  function refreshDoll() {
    if (!ready3D) return;
    var cId = lTab === 'colors' && tried && UI.state === 'locker' ? tried : save.color, hId = lTab === 'hats' && tried && UI.state === 'locker' ? tried : save.hat;
    SP.art.setDoll(colorOf(cId).c, hId, !!colorOf(cId).rainbow);
  }

  // settings, from the title or from the pause screen
  function openSettings(from) {
    UI.back = from;
    if (from === 'title') UI.state = 'settings';
    show('settings');
    $('sSens').value = save.set.sens; $('sSensV').textContent = (+save.set.sens).toFixed(2);
    $('sFov').value = save.set.fov; $('sFovV').textContent = save.set.fov;
    $('sInv').setAttribute('aria-pressed', save.set.inv); $('sInv').classList.toggle('on', save.set.inv);
    stillDrawn = false;
  }
  function closeSettings() {
    persist();
    if (UI.back === 'pause' && UI.state === 'play') show('pause');
    else { UI.state = 'title'; show('title'); refreshTitle(); }
    stillDrawn = false;
  }
  $('setBtn').addEventListener('click', function () { J.tap(); openSettings('title'); });
  $('pSetBtn').addEventListener('click', function () { openSettings('pause'); });
  $('sBack').addEventListener('click', function () { J.back(); closeSettings(); });
  $('sSens').addEventListener('input', function () { save.set.sens = clamp(+this.value, 0.2, 3); $('sSensV').textContent = save.set.sens.toFixed(2); });
  $('sFov').addEventListener('input', function () { save.set.fov = clamp(+this.value | 0, 60, 95); $('sFovV').textContent = save.set.fov; layout(); });
  $('sInv').addEventListener('click', function () { save.set.inv = !save.set.inv; this.setAttribute('aria-pressed', save.set.inv); this.classList.toggle('on', save.set.inv); J.toggle(save.set.inv); });
  ['sSens', 'sFov'].forEach(function (id) { $(id).addEventListener('change', persist); });

  /* ------------------------------------------------------------ the loop */
  Kit.keys.captureTab(function () { return UI.state === 'play' && !UI.paused && W && !W.over && surfaceFocused(); });
  function update(dt) {
    var K = Kit.keys;
    if (UI.state === 'play') {
      if (!UI.paused) {
        if (K.pressed('KeyP') || K.pressed('Escape')) pause();
        else playStep(dt);
      } else if (K.pressed('KeyP') || K.pressed('Escape')) {
        if (!setEl.hidden) closeSettings(); else resume();
      }
    } else if (UI.state === 'title') {
      if (K.pressed('Enter') || K.pressed('NumpadEnter') || K.pressed('Space')) startMatch();
      demoStep(dt);
    } else if (UI.state === 'locker' || UI.state === 'howto' || UI.state === 'settings') {
      if (K.pressed('Escape')) { if (UI.state === 'settings') closeSettings(); else { tried = null; UI.state = 'title'; show('title'); refreshTitle(); } }
      demoStep(dt);
    } else if (UI.state === 'over') {
      if ((K.pressed('Enter') || K.pressed('NumpadEnter') || K.pressed('Space') || K.pressed('KeyR')) && performance.now() - overAt > 600) startMatch();
      else if (K.pressed('Escape')) goTitle();
      if (coinAnim) {
        coinAnim.t += dt;
        var v = M.round(coinAnim.to * M.min(1, coinAnim.t / 1.1));
        if (v !== coinAnim.shown) { coinAnim.shown = v; $('oCoins').textContent = '+' + v; if (v % 3 === 0) J.coin(1 + (v / 3 | 0) % 5); }
        if (coinAnim.t > 1.1) coinAnim = null;
      }
    }
    K.endFrame();
  }
  // Where the camera is: your eyes in a match; circling the arena on the title and the results.
  function view(dt) {
    var p = W.player;
    if (UI.state === 'play' && !demo) {
      if (p.alive || W.over) {
        var sx = 0, sy = 0;
        if (shakeT > 0 && dt > 0) { shakeT = M.max(0, shakeT - dt); sx = (M.random() - 0.5) * shakeT * 0.12; sy = (M.random() - 0.5) * shakeT * 0.12; }
        return { x: p.x, y: p.y + SP.EYE, z: p.z, yaw: p.yaw + sx, pitch: p.pitch + sy, hands: p.alive && !W.over, moving: M.hypot(p.vx, p.vz) > 1 };
      }
      // splatted: float up and look at whoever did it
      var up = M.min(1, (2.6 - p.dead) / 1.2), k = killer && killer.alive ? killer : null;
      var y = p.y + SP.EYE + up * 2.5, yaw = p.yaw, pitch = -0.4 * up;
      if (k) { yaw = M.atan2(-(k.x - p.x), -(k.z - p.z)); pitch = M.atan2(k.y + 1 - y, M.hypot(k.x - p.x, k.z - p.z)); }
      return { x: p.x, y: y, z: p.z, yaw: yaw, pitch: pitch, hands: false };
    }
    orbitT += dt;
    var a = orbitT * 0.12 + 0.6, r = UI.state === 'over' ? 24 : 27, h = UI.state === 'over' ? 17 : 13;
    var x = M.sin(a) * r, z = M.cos(a) * r;
    return { x: x, y: h, z: z, yaw: M.atan2(x, z), pitch: -M.atan2(h - 1, r) + 0.12, hands: false };
  }
  function render() {
    if (!ready3D) return;
    var now = performance.now(), dt = M.min(0.1, (now - lastR) / 1000); lastR = now;
    var still = UI.state === 'play' && UI.paused && setEl.hidden;
    if (still && stillDrawn) return;
    var playing = UI.state === 'play' && (!UI.paused || !setEl.hidden);
    if (!still && !pace.mayDraw(now, playing)) return;
    stillDrawn = still;
    var frozen = UI.state === 'play' && UI.paused;
    SP.art.sync(W, frozen ? 0 : dt, view(frozen ? 0 : dt));
    SP.art.draw();
    if (UI.state === 'title' || UI.state === 'locker') {
      dollT += dt;
      var spot = $(UI.state === 'title' ? 'tDoll' : 'lDoll').getBoundingClientRect();
      if (spot.width > 40 && spot.height > 40) SP.art.drawDoll(spot.left, spot.top, spot.width, spot.height, dollT);
    }
    pace.markDrawn();
    perf.frames++;
  }

  /* ------------------------------------------------------------ boot */
  function boot3D() {
    var gfx = Kit.gfx('splat-strike', { apply: function () { layout(); } });
    var r = SP.art.init(canvas, { antialias: !gfx.light && !Kit.webgl.isSoftware(), gfx: gfx, low: gfx.light });
    if (!r) { show(null); return; }
    pace = Kit.webgl.pacer(r, { software: Kit.webgl.isSoftware() });
    Kit.webgl.watchContext(canvas, { onRestored: function () { stillDrawn = false; } });
    ready3D = true;
    layout();
    goTitle();
    Kit.loop(update, render, { paused: function () { return UI.state !== 'play' || UI.paused; } });

    window.__game = {
      get state() {
        var p = W.player;
        return { ui: UI.state, paused: UI.paused, demo: demo, mode: W.mode, map: W.map.def.id, countdown: +M.max(0, countdown).toFixed(2), matchT: +W.t.toFixed(3), over: W.over,
          result: W.result || '', place: W.place || 0, team: W.team.slice(), skill: +W.skill.toFixed(3), locked: lock.on, drag: lock.drag,
          player: { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3), hp: M.round(p.hp), alive: p.alive,
            kills: p.kills, deaths: p.deaths, shots: p.shots, hits: p.hits, balloons: p.balloons, power: p.power },
          bots: W.ents.filter(function (e) { return !e.player; }).map(function (e) { return { name: e.name, team: e.team, alive: e.alive, hp: M.round(e.hp), x: +e.x.toFixed(2), z: +e.z.toFixed(2), kills: e.kills, deaths: e.deaths }; }),
          shots: W.shots.length, decals: SP.art.decals.count, frames: perf.frames };
      },
      save: save,
      get world() { return W; },
      start: function (o) { o = o || {}; if (o.mode) save.mode = o.mode === 'team' ? 'team' : 'ffa'; if (o.map != null) save.map = o.map | 0; startMatch(o); return this.state; },
      set god(v) { if (W) W.player.god = !!v; }, get god() { return !!(W && W.player.god); },
      set botsFrozen(v) { W.ents.forEach(function (e) { if (e.bot && !e.player) e.bot.frozen = !!v; }); },
      get botsFrozen() { return W.ents.some(function (e) { return e.bot && e.bot.frozen; }); },
      aimAt: function (i) {
        var p = W.player, b = W.ents.filter(function (e) { return !e.player; })[i];
        p.yaw = M.atan2(-(b.x - p.x), -(b.z - p.z)); p.pitch = M.atan2(b.y + 1 - (p.y + SP.EYE), M.hypot(b.x - p.x, b.z - p.z));
        return { dist: M.hypot(b.x - p.x, b.z - p.z) };
      },
      teleport: function (x, z, yaw) { var p = W.player; p.x = x; p.z = z; p.vx = p.vz = 0; if (yaw != null) p.yaw = yaw; },
      moveBot: function (i, x, z) { var b = W.ents.filter(function (e) { return !e.player; })[i]; b.x = x; b.z = z; b.vx = b.vz = 0; },
      look: look,
      trigger: function (on) { hook.fire = !!on; },
      throwOnce: function () { hook.throwP = true; },
      pause: pause, resume: resume, menu: goTitle, replay: function () { startMatch(); },
      endNow: function () { W.t = W.time; },
      give: function (n) { save.coins += n; persist(); refreshTitle(); return save.coins; },
      openLocker: openLocker,
      get perf() { return { frames: perf.frames }; }
    };
    Kit.lifecycle({ pause: function () { if (UI.state === 'play') pause(); }, reset: function () { mouse.left = false; hook.fire = false; } });
    Kit.ready();
  }
  Kit.webgl.boot(boot3D, { fallbackMs: 60 });
})();

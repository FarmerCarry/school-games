/* قفزة الإيقاع — screens, the one button, attempts and instant retries, practice checkpoints, the
 * endless remix, notes the player plays by jumping, Bloop's colours and hats, saves and play
 * statistics around the rules (engine.js, levels.js) and the drawing (art.js). */
(function () {
  'use strict';
  var Kit = window.Kit, BD = window.BD, A = BD.art, LV = window.BD_LEVELS, J = Kit.juice;
  var W = A.W, H = A.H, LIB = LV.LIB, LEVELS = LV.LEVELS, IDS = LEVELS.map(function (d) { return d.id; });
  var $ = function (id) { return document.getElementById(id); };
  var fmt = Kit.fmt;

  var canvas = $('game');
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { drawn = false; } });
  var ctx = view.ctx;
  var pointer = Kit.pointer(view);
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('beat-dash');
  var saveUI = Kit.saveStatus({ retry: persist });
  var raw = store.get('save', null), old = null;
  if (!raw) {
    var d = store.get('done', null), tot = store.get('total', null), tut = store.get('tut', null);
    if (d || tot || tut) old = { done: d, total: tot, tut: tut };
  }
  var save = BD.loadSave(raw, old, IDS);
  function persist() {
    if (store.set('save', save) === false) { saveUI.failed(); return false; }
    saveUI.saved(); return true;
  }
  var dda = Kit.dda('beat-dash', { id: 'main', target: 0.6 });

  function stars() {
    var n = 0;
    IDS.forEach(function (id) { if (save.done[id]) n++; n += (save.coins[id] || []).length; });
    n += save.endless >= 150 ? 3 : save.endless >= 80 ? 2 : save.endless >= 40 ? 1 : 0;
    return n;
  }
  function open(i) { return i === 0 || i < save.unlocked || !!save.done[IDS[i - 1]] || (save.best[IDS[i - 1]] || 0) >= 50; }

  /* ------------------------------------------------------------ state */
  var G = { scene: 'title', paused: false, li: 0, L: null, s: null, practice: false, endless: false, attempt: 0, opt: BD.forgiving(dda.level),
    deadT: 0, cps: [], roundOpen: false, coach: false, firstThorn: 0, startBest: 0, winT: 0, demo: null, demoL: null, testBot: false,
    land: 0, blink: 0, R: null, liveCoins: [] };
  var drawn = false;

  function show(id, on) { $(id).hidden = !on; }
  function setScene(sc) {
    G.scene = sc;
    show('scr-title', sc === 'title'); show('scr-levels', sc === 'levels'); show('scr-skins', sc === 'skins');
    show('scr-win', sc === 'win'); show('scr-pause', sc === 'play' && G.paused);
    show('hud', sc === 'play' || sc === 'win'); show('b-pause', sc === 'play' && !G.paused);
    document.body.dataset.scene = sc;
    drawn = false;
    if (sc === 'title') paintTitle();
    if (sc === 'levels') paintLevels();
    if (sc === 'skins') paintSkins();
    if (sc === 'play' && !G.paused && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function say(t) { $('live').textContent = t; }
  function levelDef() { return G.endless ? ENDLESS : LEVELS[G.li]; }
  var ENDLESS = { id: 'endless', name: 'بلا نهاية', speed: 1, endless: true, colors: ['#1a0838', '#ffd23f', '#38f0ff'], root: 62 };
  var ROOTS = [60, 62, 64, 57, 59, 61];
  var TUNE = [0, 2, 4, 2, 3, 4, 5, 4];
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16];

  /* ------------------------------------------------------------ title, levels, skins */
  function nextLevel() {
    for (var i = 0; i < IDS.length; i++) if (open(i) && !save.done[IDS[i]]) return i;
    return IDS.length - 1;
  }
  function paintTitle() {
    var i = nextLevel(), b = save.best[IDS[i]] || 0;
    $('tNext').textContent = '«' + LEVELS[i].name + '»' + (b ? ' · أفضل \u2066' + b + '%\u2069' : '');
    $('tEndless').textContent = save.endless ? '🏆' + fmt(save.endless) : '';
    $('skinDot').hidden = !newUnlocks();
  }
  function paintLevels() {
    $('b-practice').checked = G.practice;
    var html = '';
    LEVELS.forEach(function (def, i) {
      var id = def.id, b = save.best[id] || 0, got = save.coins[id] || [], lock = !open(i);
      var notes = ''; for (var k = 0; k < 3; k++) notes += got.indexOf(k) >= 0 ? '♪' : '·';
      html += '<button type="button" class="lv' + (lock ? ' locked' : '') + '" data-i="' + i + '" style="--c:' + def.colors[1] + ';--b:' + def.colors[0] + '"' + (lock ? ' aria-disabled="true"' : '') + '>' +
        '<span class="n">' + (i + 1) + '. ' + def.name + (save.done[id] ? ' ✅' : '') + '</span><span class="d">' + def.diff + '</span>' +
        '<span class="bar"><i style="width:' + b + '%"></i></span><span class="meta"><span dir="ltr">' + b + '%</span><span class="notes-t" dir="ltr">' + notes + '</span></span></button>';
    });
    $('lvList').innerHTML = html;
  }
  var seenStars = stars();
  function newUnlocks() {
    var n = stars();
    return A.SKINS.some(function (s) { return s.need > 0 && s.need <= n && s.need > (save.seen || 0); }) ||
      A.HATS.some(function (s) { return s.need > 0 && s.need <= n && s.need > (save.seen || 0); });
  }
  function paintSkins() {
    var n = stars();
    $('skStars').textContent = n;
    function list(arr, cur, kind) {
      return arr.map(function (s) {
        var lock = s.need > n;
        return '<button type="button" class="sk' + (s.id === cur ? ' on' : '') + (lock ? ' locked' : '') + '" data-k="' + kind + '" data-id="' + s.id + '"' + (lock ? ' aria-disabled="true"' : '') + '>' +
          (kind === 'skin' ? '<i class="sw" style="background:' + s.body + '"></i>' : '') + s.name + (lock ? ' 🔒⭐' + s.need : '') + '</button>';
      }).join('');
    }
    $('skList').innerHTML = list(A.SKINS, save.skin, 'skin');
    $('hatList').innerHTML = list(A.HATS, save.hat, 'hat');
    save.seen = n; persist();
    previewT = 0;
  }
  var previewT = 0;
  function drawPreview(dt) {
    previewT += dt;
    var c = $('skPreview').getContext('2d');
    c.clearRect(0, 0, 220, 200);
    var hop = Math.abs(Math.sin(previewT * 3)) * 30;
    A.bloop(c, 110, 180 - hop, 90, save.skin, save.hat, { vy: hop > 25 ? 0 : 5, ground: hop < 3, t: previewT });
  }

  /* ------------------------------------------------------------ attempts */
  function startLevel(i, practice) {
    closeRound();
    G.endless = false; G.li = Math.max(0, Math.min(IDS.length - 1, i | 0)); G.practice = !!practice;
    G.L = BD.build(LEVELS[G.li], LIB);
    G.firstThorn = 0;
    for (var k = 0; k < G.L.objs.length; k++) if (G.L.objs[k].t === 'thorn' || G.L.objs[k].t === 'pad') { G.firstThorn = G.L.objs[k].c; break; }
    G.attempt = 0; G.cps = []; G.startBest = save.best[IDS[G.li]] || 0;
    G.paused = false;
    newAttempt(null);
    setScene('play');
  }
  function startEndless() {
    closeRound();
    G.endless = true; G.practice = false; G.attempt = 0; G.cps = [];
    G.paused = false;
    newRemix();
    newAttempt(null);
    setScene('play');
  }
  function newRemix() {
    G.R = BD.rng(1 + Math.floor(Math.random() * 1e9));
    G.L = BD.newLevel(ENDLESS);
    BD.addChunk(G.L, LIB.run8); BD.addChunk(G.L, LIB.run8);
    while (G.L.len < 60) BD.extend(G.L, LIB, LV.GROUPS, G.R, dda.level);
  }
  function newAttempt(cp) {
    if (G.endless && G.attempt > 0) newRemix();
    G.opt = BD.forgiving(dda.level);
    G.s = cp ? BD.clone(cp) : BD.start(G.L);
    G.s.ev = []; G.s.dead = false; G.s.prev = true; // a held button keeps jumping, but is not a fresh press for a ring
    G.deadT = 0; G.land = 0; fx.clear();
    G.liveCoins = [];
    G.attempt++; save.attempts++;
    if (!G.roundOpen) {
      G.roundOpen = true;
      Kit.stats.round(G.endless ? 'endless' : IDS[G.li] + (G.practice ? ':practice' : ''));
      Kit.track.tier(dda.tier);
    }
    G.coach = !G.endless && G.li === 0 && !save.tut && !G.practice;
    if (G.coach && G.attempt === 1) Kit.stats.tutorial('start');
    A.cam.x = G.s.x;
    paintHud(true);
    $('splash').hidden = true;
  }
  function closeRound() { if (G.roundOpen) { G.roundOpen = false; Kit.stats.end('quit'); } }

  function pctNow() { return G.endless ? 0 : BD.pct(G.L, G.s); }
  function scoreNow() { return Math.floor(G.s.x / 4); }

  function died() {
    var s = G.s;
    if (G.endless) {
      var sc = scoreNow(), newBest = sc > save.endless;
      if (G.roundOpen) { G.roundOpen = false; Kit.stats.end('lose', sc); }
      dda.result(Math.min(1, sc / 60));
      if (newBest) save.endless = sc;
      persist();
      splash(newBest ? '🏆 رقم جديد! ' + sc : fmt(sc), newBest ? 'نبضة' : 'الأفضل \u2066' + fmt(save.endless) + '\u2069');
      if (newBest && J) J.levelUp();
      return;
    }
    var pct = BD.pct(G.L, s), id = IDS[G.li];
    if (!G.practice) {
      if (G.roundOpen) { G.roundOpen = false; Kit.stats.end('lose', pct); }
      dda.result(Math.min(1, pct / 50));
      if (pct > (save.best[id] || 0)) {
        var was = save.best[id] || 0;
        save.best[id] = pct;
        if (pct >= 50 && was < 50 && G.li + 1 < IDS.length && !open(G.li + 1)) { /* opens below */ }
        splash('أفضل! ' + pct + '%', was ? 'كان \u2066' + was + '%\u2069' : '');
        if (J) J.chime(3);
      }
    }
    persist();
  }
  function splash(big, small) {
    var el = $('splash');
    el.innerHTML = '';
    el.appendChild(document.createTextNode(big));
    if (small) { var sm = document.createElement('small'); sm.textContent = small; el.appendChild(sm); }
    el.hidden = false;
  }
  function won() {
    var id = IDS[G.li], firstTime = !save.done[id], before = stars();
    var wasOpen = G.li + 1 < IDS.length ? open(G.li + 1) : true;
    if (G.roundOpen) { G.roundOpen = false; Kit.stats.end('win', 100); }
    if (!G.practice) dda.result(1);
    save.best[id] = 100;
    save.done[id] = true;
    if (G.practice) { /* practice finishes count as finished, so the next song opens */ }
    persist();
    var after = stars();
    $('wTitle').textContent = G.practice ? 'أنهيت التدريب! 💎' : 'أنهيت المرحلة! 🎉';
    $('wSub').textContent = '«' + LEVELS[G.li].name + '»';
    $('wAtt').textContent = G.attempt;
    $('wNotes').textContent = (save.coins[id] || []).length + '/3';
    $('wStars').textContent = after;
    var news = [];
    if (!wasOpen && G.li + 1 < IDS.length) news.push('🔓 فتحت «' + LEVELS[G.li + 1].name + '»');
    A.SKINS.concat(A.HATS).forEach(function (s) { if (s.need > before && s.need <= after) news.push('🎨 جديد: ' + s.name); });
    $('wNews').hidden = !news.length;
    $('wNews').textContent = news.join(' · ');
    show('b-win-next', G.li + 1 < IDS.length);
    G.winT = 0;
    setScene('win');
    if (J) { J.levelUp(); if (firstTime) setTimeout(function () { J.chime(4); }, 350); }
    fx.burst(W / 2, H / 2, { count: 60, colors: ['#ffd23f', '#ff4fd8', '#38f0ff', '#4be08a'], speed: 520, life: 1.4, size: 9, gravity: 500 });
    say('أنهيت المرحلة');
  }

  /* ------------------------------------------------------------ sound: the player plays the tune */
  function noteHz(step) {
    var root = G.endless ? ENDLESS.root : ROOTS[G.li % ROOTS.length], deg = PENTA[TUNE[step % TUNE.length]];
    return 440 * Math.pow(2, (root + deg - 69) / 12);
  }
  function tone(o) { if (Kit.audio && Kit.audio.tone) Kit.audio.tone(o); }
  function playNote(kind) {
    var beat = Math.round(G.s.x / 4), f = noteHz(beat);
    if (kind === 'jump') { tone({ freq: f, type: 'triangle', dur: 0.16, vol: 0.12 }); tone({ freq: f * 2, type: 'sine', dur: 0.1, vol: 0.04 }); }
    else if (kind === 'ring') { tone({ freq: f * 1.5, type: 'sine', dur: 0.2, vol: 0.14 }); tone({ freq: f * 2, type: 'sine', dur: 0.22, vol: 0.08, delay: 0.04 }); }
    else if (kind === 'pad') { tone({ freq: f / 2, to: f * 2, type: 'triangle', dur: 0.2, vol: 0.14 }); }
  }

  /* ------------------------------------------------------------ events */
  function handle(s) {
    var p;
    for (var i = 0; i < s.ev.length; i++) {
      var e = s.ev[i];
      switch (e.type) {
        case 'jump': playNote('jump'); Kit.stats.act(); p = me(); fx.burst(p[0], p[1], { count: 4, color: '#ffffff', speed: 90, life: 0.3, size: 5, gravity: 200 }); break;
        case 'land': G.land = 1; if (e.power > 0.3) { p = me(); fx.burst(p[0], p[1], { count: 6, color: levelDef().colors[2], speed: 120, life: 0.3, size: 5, gravity: 300 }); } break;
        case 'ring': playNote('ring'); p = me(); fx.burst(p[0], p[1] - 20, { count: 10, color: '#ffd23f', speed: 200, life: 0.4, size: 6, gravity: 0 }); break;
        case 'pad': playNote('pad'); if (J) J.whoosh(1); break;
        case 'mode': if (J) J.whoosh(e.mode === 'glide' ? 1.2 : 0.7); say(e.mode === 'glide' ? 'اضغط مطولًا لترتفع' : 'عُد للقفز'); break;
        case 'speed': if (J) J.whoosh(1.4); shake.add(3); break;
        case 'coin':
          G.liveCoins.push(e.idx);
          if (J) J.star ? J.star() : J.chime(3);
          p = me(); fx.burst(p[0], p[1] - 30, { count: 14, color: '#ffd23f', speed: 260, life: 0.6, size: 7, gravity: 300 });
          if (!G.practice && !G.endless) {
            var id = IDS[G.li], got = save.coins[id] || (save.coins[id] = []);
            if (got.indexOf(e.idx) < 0) { got.push(e.idx); persist(); }
          }
          paintHud(true);
          break;
        case 'die':
          p = me();
          fx.burst(p[0], p[1] - 20, { count: 26, colors: [A.skin(save.skin).body, '#ffffff', '#ff3d7f'], speed: 420, life: 0.7, size: 9, gravity: 600 });
          shake.add(8);
          if (J) J.fail();
          died();
          break;
        case 'win': break;
      }
    }
    s.ev.length = 0;
  }
  function me() { return [A.sx(G.s.x + 0.4), A.sy(G.s.y)]; }

  /* ------------------------------------------------------------ HUD */
  var cache = {};
  function setT(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
  function paintHud(force) {
    if (force) cache = {};
    var def = levelDef();
    $('hud').classList.toggle('endless', G.endless);
    if (G.endless) {
      setT('hPct', fmt(scoreNow()));
      setT('hName', '♾️ بلا نهاية · الأفضل ' + fmt(save.endless));
      $('hFill').style.width = '0%'; $('hBest').style.right = '0%';
    } else {
      var pct = pctNow();
      setT('hPct', pct + '%');
      setT('hName', def.name + (G.practice ? ' · تدريب 💎' : ''));
      if (cache.fill !== pct) { cache.fill = pct; $('hFill').style.width = pct + '%'; }
      $('hBest').style.right = (save.best[def.id] || 0) + '%';
    }
    setT('hAttempt', 'المحاولة ' + G.attempt);
    if (force) {
      var got = G.endless ? [] : (save.coins[def.id] || []).concat(G.liveCoins), notes = $('hNotes').children;
      $('hNotes').hidden = G.endless;
      for (var i = 0; i < 3; i++) notes[i].className = got.indexOf(i) >= 0 ? 'got' : '';
    }
  }

  /* ------------------------------------------------------------ input */
  function holding() {
    if (G.testBot) return BD.bot(G.L, G.s, G.opt);
    return Kit.keys.anyDown(['Space', 'ArrowUp', 'KeyW']) || pointer.down;
  }
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var c = e.code;
    if (G.scene === 'title' && (c === 'Space' || c === 'Enter')) { e.preventDefault(); if (Kit.audio.unlock) Kit.audio.unlock(); startLevel(nextLevel(), false); }
    else if (G.scene === 'play' && G.paused) {
      if (c === 'KeyP' || c === 'Escape' || c === 'Enter' || c === 'Space') { e.preventDefault(); resume(); }
      else if (c === 'KeyR') restart();
    } else if (G.scene === 'win' && G.winT > 0.5) {
      if (c === 'Space' || c === 'Enter') { e.preventDefault(); G.li + 1 < IDS.length ? startLevel(G.li + 1, G.practice) : setScene('levels'); }
      else if (c === 'KeyR') startLevel(G.li, G.practice);
      else if (c === 'Escape') setScene('levels');
    } else if ((G.scene === 'levels' || G.scene === 'skins') && c === 'Escape') setScene('title');
  });

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    shake.update(dt); fx.update(dt);
    G.blink = (G.blink + dt) % 4;
    if (G.scene === 'play' && !G.paused) updatePlay(dt);
    else if (G.scene === 'title' || G.scene === 'levels' || G.scene === 'skins') updateDemo(dt);
    else if (G.scene === 'win') G.winT += dt;
    if (G.scene === 'skins') drawPreview(dt);
    Kit.keys.endFrame(); pointer.endFrame();
  }
  function updatePlay(dt) {
    if (Kit.keys.anyPressed(['KeyP', 'Escape'])) { pause(); return; }
    if (Kit.keys.pressed('KeyR')) { restart(); return; }
    var s = G.s;
    G.land = Math.max(0, G.land - dt * 6);
    if (s.dead) {
      G.deadT += dt;
      if (G.deadT >= (G.endless ? 1.1 : 0.6)) respawn();
      return;
    }
    var hold = holding();
    BD.tick(G.L, s, hold, G.opt);
    if (G.endless) while (G.L.len < s.x + 40) BD.extend(G.L, LIB, LV.GROUPS, G.R, dda.level);
    handle(s);
    A.cam.x = s.x;
    if (s.won) { won(); return; }
    if (G.practice && !s.dead) checkpoint(s);
    if (G.coach) {
      var ahead = G.firstThorn - (s.x + 0.8);
      $('coach').hidden = !(ahead > 0 && ahead < 2.4 && s.ground);
      if (s.x > G.firstThorn + 1.5) { G.coach = false; save.tut = true; persist(); $('coach').hidden = true; Kit.stats.tutorial('done'); }
    } else $('coach').hidden = true;
    if (!$('splash').hidden && G.deadT === 0 && s.t > 1.2) $('splash').hidden = true;
    paintHud(false);
  }
  function checkpoint(s) {
    var last = G.cps[G.cps.length - 1], lastX = last ? last.x : 0;
    var ok = s.mode === 'glide' ? s.y > 2 && s.y < 6 && Math.abs(s.vy) < 3 : s.ground;
    if (ok && s.x - lastX >= 10) {
      // only where the next two cells are safe to run through
      var c = Math.floor(s.x), safe = true;
      for (var k = c; k <= c + 3; k++) { var l = G.L.cols[k]; if (l && l.some(function (o) { return o.t === 'thorn'; })) safe = false; if (s.mode === 'run' && G.L.ground[k] === 0) safe = false; }
      if (safe) { var cp = BD.clone(s); cp.ev = null; G.cps.push(cp); }
    }
  }
  function respawn() {
    var cp = null;
    if (G.practice) for (var i = G.cps.length - 1; i >= 0; i--) if (G.cps[i].x <= G.s.x - 2) { cp = G.cps[i]; break; }
    G.cps = G.cps.filter(function (c) { return !cp || c.x <= cp.x; });
    newAttempt(cp);
  }
  function restart() {
    closeRound();
    Kit.keys.reset();
    G.paused = false;
    G.cps = [];
    if (!G.endless) G.startBest = save.best[IDS[G.li]] || 0;
    newAttempt(null);
    setScene('play');
  }
  function updateDemo(dt) {
    if (!G.demo || G.demo.dead || G.demo.won || G.demo.x > 160) { G.demoL = BD.build(LEVELS[0], LIB); G.demo = BD.start(G.demoL); }
    var o = BD.forgiving(0);
    BD.tick(G.demoL, G.demo, BD.bot(G.demoL, G.demo, o), o);
    G.demo.ev.length = 0;
  }

  function render() {
    if ((G.paused || G.scene === 'win') && drawn) return;
    drawn = true;
    var g = ctx, demo = G.scene !== 'play' && G.scene !== 'win';
    var L = demo ? G.demoL : G.L, s = demo ? G.demo : G.s;
    if (!L || !s) return;
    var def = demo ? LEVELS[0] : levelDef(), t = s.t;
    var keep = A.cam.x;
    if (demo) A.cam.x = s.x;
    g.save();
    if (shake.x || shake.y) g.translate(shake.x, shake.y);
    A.back(g, def.colors, s.x, t, demo);
    var glide = s.mode === 'glide';
    A.level(g, L, s, def.colors, t, demo || G.endless ? null : save.coins[def.id], glide);
    if (!demo && !G.endless) {
      var best = save.best[def.id] || 0;
      if (best > 0 && best < 100) A.marker(g, L.end * best / 100, 'الأفضل\n' + best + '%', '#ffd23f');
      if (G.practice) G.cps.forEach(function (c) { A.flag(g, c.x + 0.4, c.y); });
    }
    if (!demo && G.endless && save.endless > 0) A.marker(g, save.endless * 4, 'الأفضل\n' + save.endless, '#ffd23f');
    // the trail
    if (!s.dead) {
      g.fillStyle = A.skin(demo ? 'bloop' : save.skin).body;
      for (var k = 1; k <= 5; k++) { g.globalAlpha = 0.25 - k * 0.04; g.beginPath(); g.arc(A.sx(s.x + 0.4 - k * 0.35), A.sy(s.y + 0.4 + (s.ground ? 0 : -s.vy * 0.004 * k)), 14 - k * 2, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
      A.bloop(g, A.sx(s.x + 0.4), A.sy(s.y), BD.PHYS.W * A.CELL * 1.05, demo ? 'bloop' : save.skin, demo ? 'phones' : save.hat,
        { vy: s.vy, ground: s.ground, glide: glide, t: t, land: G.land, blink: G.blink > 3.85 });
    }
    fx.draw(g);
    g.restore();
    if (demo) A.cam.x = keep;
  }

  /* ------------------------------------------------------------ pause and buttons */
  function pause() {
    if (G.scene !== 'play' || G.paused) return;
    G.paused = true;
    $('b-toggle-practice').textContent = G.endless ? '♾️ جديد' : G.practice ? '🎵 العب عاديًا' : '💎 تدريب';
    setScene('play');
    say('استراحة');
  }
  function resume() { if (G.paused) { G.paused = false; Kit.keys.reset(); pointer.reset(); setScene('play'); } }
  function toMenu(sc) { closeRound(); G.paused = false; setScene(sc); }
  Kit.lifecycle({ pause: pause, reset: function () { pointer.reset(); } });

  function on(id, fn) {
    $(id).addEventListener('click', function (e) {
      if (Kit.audio.unlock) Kit.audio.unlock();
      if (J) J.tap();
      fn(e);
      if (e.detail > 0 && e.currentTarget.blur) e.currentTarget.blur();
    });
  }
  on('b-play', function () { startLevel(nextLevel(), false); });
  on('b-levels', function () { setScene('levels'); });
  on('b-endless', startEndless);
  on('b-skins', function () { setScene('skins'); });
  on('b-lv-back', function () { setScene('title'); });
  on('b-sk-back', function () { setScene('title'); });
  on('b-pause', pause);
  on('b-resume', resume);
  on('b-restart', restart);
  on('b-menu', function () { toMenu(G.endless ? 'title' : 'levels'); });
  on('b-toggle-practice', function () { if (G.endless) restart(); else startLevel(G.li, !G.practice); });
  on('b-win-next', function () { startLevel(G.li + 1, G.practice); });
  on('b-win-again', function () { startLevel(G.li, G.practice); });
  on('b-win-menu', function () { setScene('levels'); });
  $('b-practice').addEventListener('change', function (e) { G.practice = e.target.checked; if (J) J.select(); });
  $('lvList').addEventListener('click', function (e) {
    var b = e.target.closest('.lv');
    if (!b) return;
    var i = +b.dataset.i;
    if (!open(i)) { if (J) J.error(); return; }
    if (Kit.audio.unlock) Kit.audio.unlock();
    startLevel(i, G.practice);
  });
  function pick(e) {
    var b = e.target.closest('.sk');
    if (!b) return;
    var arr = b.dataset.k === 'skin' ? A.SKINS : A.HATS, it = arr.filter(function (x) { return x.id === b.dataset.id; })[0];
    if (!it || it.need > stars()) { if (J) J.error(); return; }
    if (b.dataset.k === 'skin') save.skin = it.id; else save.hat = it.id;
    if (J) J.select();
    persist(); paintSkins();
  }
  $('skList').addEventListener('click', pick);
  $('hatList').addEventListener('click', pick);

  /* ------------------------------------------------------------ boot */
  Kit.loop(update, render, { paused: function () { return G.paused || G.scene === 'win'; } });
  setScene('title');
  window.__game = {
    get scene() { return G.scene; },
    get state() {
      var s = G.s;
      return { scene: G.scene, paused: G.paused, x: s ? s.x : 0, y: s ? s.y : 0, pct: s && !G.endless ? BD.pct(G.L, s) : 0, dead: s ? s.dead : false,
        attempt: G.attempt, mode: s ? s.mode : 'run', level: G.endless ? 'endless' : IDS[G.li], practice: G.practice, endless: G.endless,
        score: s && G.endless ? scoreNow() : 0, checkpoints: G.cps.length, jumps: s ? s.jumps : 0 };
    },
    start: function (i, practice) { startLevel(i || 0, practice); },
    endless: startEndless,
    bot: function (on) { G.testBot = !!on; },
    level: function () { return G.L; }
  };
  Kit.ready();
})();

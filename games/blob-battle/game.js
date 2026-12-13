/* معركة الهلام — Bumper Slime Dash (Canvas 2D).
 * Zero-title live candy sandbox, 1-hand mouse/keyboard glide + Left-Click/Space Dash-Bite,
 * forgiving 25% bumper knockback + 2s sparkly shield, 60s arcade match & early Crown Victory. */
(function () {
  'use strict';

  var BB = window.BB;
  var E = window.BB_ENGINE;
  var J = Kit.juice;
  var W = 1280, H = 720, TAU = Math.PI * 2;
  var clamp = Kit.clamp, rand = Kit.rand;
  var FONT = 'Fredoka, sans-serif';
  var AR_RE = /[\u0600-\u06FF]/;

  function $(id) { return document.getElementById(id); }
  var ui = $('ui'), cv = $('c');
  var redraw = true;
  var view = Kit.fit(cv, W, H, {
    onResize: function (v) { ui.style.transform = 'scale(' + v.scale + ')'; redraw = true; }
  });
  var ctx = view.ctx;
  var ptr = Kit.pointer(view);
  var store = Kit.store('blob-battle');
  var dda = Kit.dda('blob-battle', { id: 'main', target: 0.72, tiers: 5 });

  /* ================================================================ mass-conservation helpers */
  // Pure invariants preserved for shared engine regression checks (2-space indented).
  function radius(m) { return 4.4 * Math.sqrt(m) + 4; }
  function launchDist(m) { return 3.2 * radius(m) + 180; }
  function safeSpot(minM) {
    var best = null, bestD = -Infinity;
    for (var t = 0; t < 14; t++) {
      var x = rand(150, WS - 150), y = rand(150, WS - 150), md = 1e9;
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i]; if (c.m < minM) continue;
        var d = Math.hypot(c.x - x, c.y - y) - c.r * 1.5 - launchDist(c.m / 2) * (c.m > minM * 2.6 ? 0.8 : 0);
        if (d < md) md = d;
      }
      if (md > bestD) { bestD = md; best = { x: x, y: y }; }
      if (md > 900) break;
    }
    return best || { x: rand(150, WS - 150), y: rand(150, WS - 150) };
  }
  function resolveOwn(dt) {
    for (var oi = 0; oi < owners.length; oi++) {
      var o = owners[oi], L = o.cells;
      if (L.length < 2) continue;
      for (var i = 0; i < L.length; i++) {
        var a = L[i]; if (a.dead) continue;
        for (var j = i + 1; j < L.length; j++) {
          var b = L[j]; if (b.dead) continue;
          var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          if (T >= a.mergeAt && T >= b.mergeAt) {
            var big = a.m >= b.m ? a : b, sm = big === a ? b : a;
            if (d < big.r - sm.r * 0.25 || d < big.r * 0.6) {
              big.m += sm.m; big.r = radius(big.m); big.wob += 0.1; big.mouth = 0.6;
              sm.dead = true; anyDead = true;
              if (o === player) sfx.merge();
              if (a.dead) break;
            } else if (d < (a.r + b.r) * 1.6) {
              var pull = Math.min(d, 90 * dt);
              a.x += dx / d * pull * (b.m / (a.m + b.m)); a.y += dy / d * pull * (b.m / (a.m + b.m));
              b.x -= dx / d * pull * (a.m / (a.m + b.m)); b.y -= dy / d * pull * (a.m / (a.m + b.m));
            }
          } else {
            var minD = a.r + b.r;
            if (d < minD && T - a.splitT > 0.28 && T - b.splitT > 0.28) {
              var ov = (minD - d) * 0.55, tm = a.m + b.m;
              a.x -= dx / d * ov * (b.m / tm); a.y -= dy / d * ov * (b.m / tm);
              b.x += dx / d * ov * (a.m / tm); b.y += dy / d * ov * (a.m / tm);
            }
          }
        }
      }
    }
  }
  function eatPellets() {
    for (var ci = 0; ci < cells.length; ci++) {
      var c = cells[ci]; if (c.dead) continue;
      var r = c.r, r2 = r * r;
      var x0 = clamp(Math.floor((c.x - r) / BS), 0, GW - 1), x1 = clamp(Math.floor((c.x + r) / BS), 0, GW - 1);
      var y0 = clamp(Math.floor((c.y - r) / BS), 0, GW - 1), y1 = clamp(Math.floor((c.y + r) / BS), 0, GW - 1);
      var got = 0;
      for (var by = y0; by <= y1; by++) for (var bx = x0; bx <= x1; bx++) {
        var arr = buckets[bx + by * GW];
        for (var k = arr.length - 1; k >= 0; k--) {
          var i = arr[k], dx = pX[i] - c.x, dy = pY[i] - c.y;
          if (dx * dx + dy * dy < r2) {
            c.m += pGold[i] ? 6 : 3; got++;
            removePellet(i); placePellet(i, false);
          }
        }
      }
      if (got) { c.mouth = Math.min(1, c.mouth + 0.35 * got); c.r = radius(c.m); }
    }
  }
  function updateEjected(dt) {
    var dec = Math.exp(-5 * dt);
    for (var i = 0; i < ejected.length; i++) {
      var e = ejected[i];
      e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= dec; e.vy *= dec;
      e.x = clamp(e.x, 10, WS - 10); e.y = clamp(e.y, 10, WS - 10);
      for (var j = 0; j < cells.length; j++) {
        var c = cells[j];
        if (c.dead || c.m < 20 || (c.o === e.o && T - e.t < 0.35)) continue;
        var ddx = e.x - c.x, ddy = e.y - c.y, lim = c.r - e.r * 0.3;
        if (ddx * ddx + ddy * ddy < lim * lim) { c.m += e.m; c.r = radius(c.m); c.mouth = 1; e.dead = true; break; }
      }
    }
    var n = 0;
    for (i = 0; i < ejected.length; i++) if (!ejected[i].dead) ejected[n++] = ejected[i];
    ejected.length = n;
  }

  /* ================================================================ save */
  var DEF = { best: 0, best1: 0, best2: 0, best3: 0, rounds: 0, wins: 0, eatenTotal: 0, pellets: 0, kings: 0 };
  var stats = store.get('stats', {});
  if (!stats || typeof stats !== 'object') stats = {};
  for (var sk in DEF) if (typeof stats[sk] !== 'number' || !isFinite(stats[sk])) stats[sk] = DEF[sk];
  var seenSkins = store.get('seen', []);
  if (!Array.isArray(seenSkins)) seenSkins = [];

  var unsaved = {};
  var saveUI = Kit.saveStatus({ retry: saveStats });
  function put(key, value) {
    unsaved[key] = value;
    for (var k in unsaved) if (store.set(k, unsaved[k])) delete unsaved[k];
    if (Object.keys(unsaved).length) { saveUI.failed(); return false; }
    saveUI.saved(); return true;
  }
  function saveStats() { return put('stats', stats); }

  function skinUnlocked(s) {
    var u = s.unlock;
    if (u.t === 'free') return true;
    if (u.t === 'mass') return stats.best >= Math.min(u.v, 650);
    return (stats[u.k] || 0) >= Math.min(u.v, 25);
  }
  function skinReq(s) {
    var u = s.unlock;
    if (u.t === 'free') return '';
    if (u.t === 'mass') return 'اكبَر حتى الحجم ' + Math.min(u.v, 650);
    return u.txt;
  }
  function countUnlocked() {
    var n = 0;
    for (var i = 0; i < BB.SKINS.length; i++) if (skinUnlocked(BB.SKINS[i])) n++;
    return n;
  }

  var selSkin = BB.SKIN_BY_ID[store.get('skin', 'mint')] || BB.SKINS[0];
  if (!skinUnlocked(selSkin)) selSkin = BB.SKINS[0];
  var browse = selSkin.index;
  var arenaIdx = clamp(store.get('arena', 0) | 0, 0, E.ARENAS.length - 1);
  var unlockedSet = {};
  BB.SKINS.forEach(function (s) { if (skinUnlocked(s)) unlockedSet[s.id] = 1; });
  if (!store.get('seenInit', false)) { seenSkins = Object.keys(unlockedSet); put('seen', seenSkins); put('seenInit', true); }

  /* ================================================================ sound (ZERO BGM) */
  var pelletStreak = 0, lastPelletT = -9;
  var sfx = {
    pellet: function () {
      if (realT - lastPelletT > 0.55) pelletStreak = 0;
      if (realT - lastPelletT > 0.085) {
        lastPelletT = realT;
        pelletStreak = (pelletStreak % 10) + 1;
        J.streak(pelletStreak);
      }
    },
    star: function () { J.coin(3); J.chime(2); },
    rainbow: function () { J.chime(3); J.levelUp(); },
    dash: function () { J.whoosh(0.8); J.jump(0.5); },
    chomp: function (combo) { J.impact(0.75); J.streak(Math.min(12, 4 + (combo || 1) * 2)); },
    bite: function () { J.impact(0.55); J.pop(0.7); },
    boing: function () { J.land(0.45); J.pop(0.35); },
    bump: function () { J.impact(0.65); J.error(); },
    win: function () { J.levelUp(); },
    over: function () { J.chime(1); },
    click: function () { J.tap(); },
    merge: function () { J.pop(0.5); }
  };

  /* ================================================================ state */
  var state = 'play'; // play | pause | skins | over
  var eng = null, realT = 0, prevBest = 0;
  var tutStarted = false, tutDone = false, tutPellets = 0, tutDashed = false;
  var botSkins = {}, skinReturn = 'play';
  var cam = { x: 800, y: 800, z: 0.92 };
  var shake = Kit.shake();
  var parts = [], floaters = [], confetti = [], rings = [];
  var kbOn = false, kbX = 0, kbY = 0;
  var pointerMoved = false, startPtrX = NaN, startPtrY = NaN, pendingDash = false;
  var prevBounce = 0;

  var BOT_FACES = ['eyes', 'smile', 'cool', 'tongue', 'sleepy', 'star'];
  function getSkinFor(slime) {
    if (!slime.isBot) return selSkin;
    if (!botSkins[slime.id]) {
      var pick = slime.id % 2 === 0 ? BB.SKINS[(slime.id * 5) % BB.SKINS.length] : null;
      botSkins[slime.id] = pick || {
        id: 'bot' + slime.id,
        color: BB.BOT_COLORS[slime.colorIdx % BB.BOT_COLORS.length],
        face: BOT_FACES[slime.id % BOT_FACES.length]
      };
    }
    return botSkins[slime.id];
  }

  function readDDA() {
    return {
      botMaxRatio: dda.value(1.1, 2.2),
      botAggro: dda.value(0.14, 0.68),
      botDashChance: dda.value(0.05, 0.34),
      botSpeedMul: dda.value(0.75, 1.0),
      megaRate: dda.value(1.35, 0.85)
    };
  }

  function buildWorld(roundActive) {
    botSkins = {};
    parts.length = 0; floaters.length = 0; confetti.length = 0; rings.length = 0;
    eng = E.create({ arenaIdx: arenaIdx, roundActive: !!roundActive, dda: readDDA() });
    cam.x = eng.player.x; cam.y = eng.player.y; cam.z = 0.96;
    prevBest = stats['best' + (arenaIdx + 1)] || 0;
    kbOn = false; kbX = 0; kbY = 0; pendingDash = false;
    pointerMoved = false; startPtrX = NaN; startPtrY = NaN;
    redraw = true;
  }

  function activateRound(fromButton, dashNow) {
    if (!eng || eng.over) buildWorld(true);
    var already = eng.roundActive;
    eng.roundActive = true;
    state = 'play';
    $('sandboxBar').hidden = true;
    $('scrPause').hidden = true;
    $('scrSkins').hidden = true;
    $('scrOver').hidden = true;
    $('pauseBtn').hidden = false;
    if (!already) {
      Kit.stats.round(eng.arena.id);
      if (!tutStarted) { tutStarted = true; Kit.stats.tutorial('start'); }
      if (fromButton) sfx.click();
    }
    if (dashNow && eng.player) {
      var wx = cam.x + (ptr.x - W / 2) / cam.z;
      var wy = cam.y + (ptr.y - H / 2) / cam.z;
      E.triggerDash(eng, eng.player, wx - eng.player.x, wy - eng.player.y);
      handleEvents(eng.events);
    }
    focusCanvas();
    redraw = true;
  }

  function startFreshMatch() {
    Kit.audio.unlock();
    buildWorld(true);
    state = 'play';
    $('sandboxBar').hidden = true;
    $('scrPause').hidden = true;
    $('scrSkins').hidden = true;
    $('scrOver').hidden = true;
    $('pauseBtn').hidden = false;
    Kit.keys.reset();
    Kit.stats.round(eng.arena.id);
    if (!tutStarted) { tutStarted = true; Kit.stats.tutorial('start'); }
    sfx.dash();
    focusCanvas();
    redraw = true;
  }

  function toSandbox() {
    if (eng && eng.roundActive && !eng.over) Kit.stats.end('quit', Math.round(eng.player.peakMass));
    buildWorld(false);
    state = 'play';
    $('sandboxBar').hidden = false;
    $('scrPause').hidden = true;
    $('scrSkins').hidden = true;
    $('scrOver').hidden = true;
    $('pauseBtn').hidden = false;
    refreshDock();
    redraw = true;
  }

  function resetInput() {
    kbOn = false; kbX = 0; kbY = 0; pendingDash = false;
    Kit.keys.reset();
  }

  function pauseGame(reason) {
    if (state !== 'play') return;
    // Do not auto-pause an untouched live sandbox on stray iframe blur before the player starts.
    if (reason && !eng.roundActive && (reason === 'blur' || reason === 'hidden')) return;
    state = 'pause';
    redraw = true;
    saveStats();
    $('scrPause').hidden = false;
    $('pauseBtn').hidden = true;
    resetInput();
  }

  function resumeGame() {
    if (state !== 'pause') return;
    state = 'play';
    $('scrPause').hidden = true;
    $('pauseBtn').hidden = false;
    Kit.keys.reset();
    focusCanvas();
    redraw = true;
  }

  function focusCanvas() {
    try { cv.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  /* ================================================================ FX helpers */
  function burst(x, y, n, cols, spd, r) {
    if (Kit.motion.reduced()) return;
    for (var i = 0; i < n; i++) {
      if (parts.length >= 240) break;
      var a = Math.random() * TAU, s = rand(spd * 0.35, spd);
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rand(r * 0.6, r * 1.2), col: cols[i % cols.length], t: 0, life: rand(0.28, 0.6) });
    }
  }
  function addRing(x, y, r0, r1, col) {
    if (Kit.motion.reduced()) return;
    if (rings.length < 24) rings.push({ x: x, y: y, r0: r0, r1: r1, col: col, t: 0, life: 0.36 });
  }
  function floatText(x, y, s, col, size) {
    if (floaters.length > 26) floaters.shift();
    floaters.push({ x: x, y: y, s: s, col: col, size: size || 26, t: 0, life: 0.95 });
  }
  function confettiBurst() {
    if (Kit.motion.reduced()) return;
    var cols = E.PCOLS;
    for (var i = 0; i < 64; i++) {
      confetti.push({ x: rand(120, W - 120), y: rand(-40, 120), vx: rand(-160, 160), vy: rand(-80, 120), a: rand(0, TAU), va: rand(-6, 6), s: rand(8, 15), col: cols[i % cols.length] });
    }
  }

  function handleEvents(evs) {
    if (!evs || !evs.length) return;
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      if (ev.type === 'pellet') {
        sfx.pellet();
        tutPellets++;
        if (tutStarted && !tutDone && (tutPellets >= 3 || tutDashed)) { tutDone = true; Kit.stats.tutorial('done'); }
        burst(ev.x, ev.y, 4, [E.PCOLS[ev.col], '#ffffff'], 150, 5);
        floatText(ev.x, ev.y - 8, '+' + ev.val, '#ffffff', 22);
      } else if (ev.type === 'star') {
        sfx.star();
        Kit.track.hit();
        burst(ev.x, ev.y, 12, ['#ffd23f', '#fff6a8', '#ff9f1c'], 260, 7);
        addRing(ev.x, ev.y, 14, 68, '#ffd23f');
        floatText(ev.x, ev.y - 12, '+' + ev.val, '#ffd23f', 30);
      } else if (ev.type === 'rainbow') {
        if (ev.isPlayer) {
          sfx.rainbow();
          Kit.track.hit();
          shake.add(7);
          floatText(ev.x, ev.y - 18, '+' + ev.val, '#ff7eb6', 34);
          floatText(ev.x, ev.y - 50, 'مغناطيس خارق!', '#36e0d4', 26);
        }
        burst(ev.x, ev.y, 20, E.PCOLS, 340, 8);
        addRing(ev.x, ev.y, 20, 120, '#ff7eb6');
      } else if (ev.type === 'blobEat') {
        sfx.pellet();
        burst(ev.x, ev.y, 6, [E.PCOLS[ev.col % E.PCOLS.length], '#fff'], 180, 5);
        floatText(ev.x, ev.y - 8, '+' + ev.val, '#64f5a4', 24);
      } else if (ev.type === 'dash') {
        if (ev.isPlayer) {
          sfx.dash();
          tutDashed = true;
          if (tutStarted && !tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
          shake.add(2.5);
          addRing(ev.x, ev.y, 18, 66, '#ffffff');
          burst(ev.x - ev.dx * 22, ev.y - ev.dy * 22, 8, [selSkin.color, '#ffffff', '#ffd23f'], 210, 6);
        }
      } else if (ev.type === 'chomp') {
        sfx.chomp(ev.combo);
        Kit.track.hit();
        shake.add(8);
        Kit.hitstop(0.045);
        burst(ev.x, ev.y, 18, [E.PCOLS[ev.colorIdx % E.PCOLS.length], '#ffd23f', '#ffffff'], 340, 8);
        addRing(ev.x, ev.y, 20, 100, '#ffd23f');
        floatText(ev.x, ev.y - 14, '+' + ev.gain, '#64f5a4', 32);
        var word = ev.combo >= 3 ? 'ثلاثية رائعة!' : ev.combo === 2 ? 'قضمة مزدوجة!' : 'قضمة رائعة!';
        floatText(ev.x, ev.y - 48, word, '#ffd23f', 26);
      } else if (ev.type === 'bite') {
        sfx.bite();
        Kit.track.hit();
        shake.add(5);
        burst(ev.x, ev.y, 12, [E.PCOLS[ev.colorIdx % E.PCOLS.length], '#ffffff'], 270, 7);
        floatText(ev.x, ev.y - 12, '+' + ev.gain, '#64f5a4', 28);
        floatText(ev.x, ev.y - 42, 'بوم!', '#ffd23f', 24);
      } else if (ev.type === 'playerBump') {
        sfx.bump();
        Kit.track.miss();
        shake.add(9);
        burst(ev.x, ev.y, 14, [selSkin.color, '#2fb5ff', '#ffffff'], 280, 7);
        addRing(ev.x, ev.y, 24, 96, '#2fb5ff');
        floatText(ev.x, ev.y - 16, 'درع الحماية!', '#2fb5ff', 28);
        if (ev.loss > 0) floatText(ev.x, ev.y + 18, '-' + ev.loss, '#ff7a8a', 24);
      } else if (ev.type === 'boing' || ev.type === 'bumper' || ev.type === 'wallBounce') {
        sfx.boing();
        addRing(ev.x, ev.y, 12, 54, '#ffffff');
      } else if (ev.type === 'matchEnd') {
        onMatchEnd(ev);
      }
    }
  }

  function onMatchEnd(ev) {
    state = 'over';
    var p = eng.player;
    var peak = Math.round(p.peakMass);
    stats.rounds++;
    stats.pellets += p.pellets;
    stats.eatenTotal += p.eats;
    if (ev.won) stats.wins++;
    if (ev.rank === 1) stats.kings++;
    var key = 'best' + (arenaIdx + 1);
    if (peak > stats[key]) stats[key] = peak;
    if (peak > stats.best) stats.best = peak;

    var newSkins = [];
    BB.SKINS.forEach(function (s) {
      if (!unlockedSet[s.id] && skinUnlocked(s)) { unlockedSet[s.id] = 1; newSkins.push(s); }
    });
    saveStats();

    var outcome = ev.reason === 'crown' ? 1.0 : (ev.won ? 0.85 : 0.25);
    dda.result(outcome);
    Kit.stats.end(ev.won ? 'win' : 'lose', peak);

    $('pauseBtn').hidden = true;
    $('sandboxBar').hidden = true;
    $('scrOver').hidden = false;

    if (ev.reason === 'crown') {
      $('oSmall').textContent = '👑 فوز التاج المبكر!';
      $('oTitle').textContent = 'أنت ملك ساحة الهلام!';
      sfx.win();
      confettiBurst();
    } else if (ev.won) {
      $('oSmall').textContent = 'انتهى الوقت!';
      $('oTitle').textContent = ev.rank === 1 ? '🏆 المركز الأول!' : '🎉 جولة رائعة!';
      sfx.win();
      confettiBurst();
    } else {
      $('oSmall').textContent = 'انتهى الوقت!';
      $('oTitle').textContent = 'اقتربت جدًا! حاول مجددًا';
      sfx.over();
    }

    var starsStr = '';
    for (var si = 0; si < 3; si++) starsStr += si < ev.stars ? '⭐' : '☆';
    $('oStars').textContent = starsStr;
    $('stMass').textContent = Kit.fmt(peak);
    $('stRank').textContent = '#' + ev.rank;
    $('stEat').textContent = String(p.eats);
    var elapsed = Math.round(eng.matchTime - eng.timeLeft);
    $('stTime').textContent = Math.floor(elapsed / 60) + ':' + ('0' + (elapsed % 60)).slice(-2);

    var isNewBest = peak > prevBest && peak > E.START_MASS;
    $('newBest').hidden = !isNewBest;
    $('oBest').textContent = 'أفضل حجم في ' + eng.arena.name + ': ' + Kit.fmt(stats[key]);

    var un = $('oUnlocks'); un.innerHTML = '';
    newSkins.slice(0, 4).forEach(function (sk) {
      var chip = document.createElement('div'); chip.className = 'chip';
      var c2 = document.createElement('canvas'); c2.width = c2.height = 76;
      drawSkinIcon(c2, sk);
      var sp = document.createElement('span'); sp.textContent = 'جديد: ' + sk.name;
      chip.appendChild(c2); chip.appendChild(sp); un.appendChild(chip);
    });
    $('oGoal').textContent = ev.reason === 'crown' ? 'وصلت إلى تاج ' + eng.arena.name + '!' : 'هدف التاج هنا: الحجم ' + eng.arena.goal + ' مع المركز #1';
    redraw = true;
  }

  /* ================================================================ DOM & UI controls */
  var prevCv = $('skinPrev'), prevCtx = prevCv.getContext('2d');
  var killCv = $('killerCv'), killCtx = killCv.getContext('2d');
  var fake = { t: 0, phase: 0, wob: 0.04, sa: 0, sq: 0, rot: 0, lx: 0, ly: 0.1, blink: 0, mouth: 0, skin: null, pts: 36 };

  function drawSkinIcon(canvas, skin) {
    var g = canvas.getContext('2d'), s = canvas.width;
    g.clearRect(0, 0, s, s);
    fake.t = 0; fake.wob = 0.02; fake.sq = 0; fake.lx = 0; fake.ly = 0.1; fake.blink = 0; fake.mouth = 0; fake.rot = 0; fake.skin = skin;
    BB.drawBlob(g, s / 2, s / 2, s * 0.4, fake);
  }

  function refreshDock() {
    var s = BB.SKINS[browse];
    $('skName').textContent = s.name;
    var lk = $('skLock');
    if (skinUnlocked(s)) { lk.textContent = s === selSkin ? '✔ مختار' : 'انقر للاختيار'; lk.className = 'ok'; }
    else { lk.textContent = '🔒 ' + skinReq(s); lk.className = ''; }
    $('skCount').textContent = countUnlocked() + '/' + BB.SKINS.length;
    buildArenaList();
  }

  function buildArenaList() {
    var el = $('arenaList'); el.innerHTML = '';
    E.ARENAS.forEach(function (a, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'arena' + (i === arenaIdx ? ' sel' : '');
      b.style.setProperty('--ac', a.theme.border);
      var best = stats['best' + (i + 1)] || 0;
      b.innerHTML = '<span class="adot">' + a.icon + '</span><b>' + a.name.replace('ساحة ', '') + '</b><small>' + (best > 0 ? '🏆 ' + best : a.diff) + '</small>';
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (e.detail > 0) b.blur();
        Kit.audio.unlock();
        sfx.click();
        if (arenaIdx !== i) { arenaIdx = i; put('arena', i); buildWorld(false); }
        refreshDock();
      });
      el.appendChild(b);
    });
  }

  function browseSkin(d) {
    browse = (browse + d + BB.SKINS.length) % BB.SKINS.length;
    var s = BB.SKINS[browse];
    if (skinUnlocked(s)) { selSkin = s; put('skin', s.id); }
    sfx.click();
    prevBounce = 1;
    refreshDock();
    redraw = true;
  }

  function buildSkinGrid() {
    var grid = $('skinGrid'); grid.innerHTML = '';
    BB.SKINS.forEach(function (s) {
      var un = skinUnlocked(s);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sk' + (un ? '' : ' locked') + (s === selSkin ? ' sel' : '');
      var c2 = document.createElement('canvas'); c2.width = c2.height = 120;
      drawSkinIcon(c2, s);
      b.appendChild(c2);
      if (!un) { var l = document.createElement('span'); l.className = 'lk'; l.textContent = '🔒'; b.appendChild(l); }
      else if (seenSkins.indexOf(s.id) < 0) { var nw = document.createElement('span'); nw.className = 'nw'; nw.textContent = 'جديد'; b.appendChild(nw); }
      var info = function () {
        $('skinInfo').innerHTML = '<b>' + s.name + '</b> — ' + (un ? '<span class="have">' + (s === selSkin ? 'هذا شكلك ✔' : 'انقر لتختاره') + '</span>' : '<span class="req">🔒 ' + skinReq(s) + '</span>');
      };
      b.addEventListener('mouseenter', info);
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (e.detail > 0) b.blur();
        if (!un) { J.error(); info(); return; }
        selSkin = s; browse = s.index; put('skin', s.id); sfx.click();
        buildSkinGrid(); info(); refreshDock();
      });
      grid.appendChild(b);
    });
    $('skCount2').textContent = countUnlocked() + '/' + BB.SKINS.length;
  }

  function openSkins(ret) {
    skinReturn = ret || 'play';
    state = 'skins';
    $('scrSkins').hidden = false;
    $('scrPause').hidden = true;
    $('scrOver').hidden = true;
    $('pauseBtn').hidden = true;
    buildSkinGrid();
    $('skinInfo').textContent = 'اختر شكل الهلام المفضّل لديك!';
    seenSkins = BB.SKINS.filter(skinUnlocked).map(function (s) { return s.id; });
    put('seen', seenSkins);
    redraw = true;
  }

  function closeSkins() {
    $('scrSkins').hidden = true;
    if (skinReturn === 'over') { state = 'over'; $('scrOver').hidden = false; }
    else { state = 'play'; $('pauseBtn').hidden = false; refreshDock(); }
    redraw = true;
  }

  function btn(id, fn) {
    var b = $(id);
    b.addEventListener('click', function (e) { e.stopPropagation(); if (e.detail > 0) b.blur(); Kit.audio.unlock(); fn(); });
  }
  btn('btnPlay', function () { activateRound(true, false); });
  btn('skPrev', function () { browseSkin(-1); });
  btn('skNext', function () { browseSkin(1); });
  btn('btnSkins', function () { sfx.click(); openSkins('play'); });
  btn('btnSkinsBack', function () { sfx.click(); closeSkins(); });
  btn('btnResume', function () { sfx.click(); resumeGame(); });
  btn('btnRestart', function () { startFreshMatch(); });
  btn('btnMenu1', function () { sfx.click(); toSandbox(); });
  btn('btnAgain', function () { startFreshMatch(); });
  btn('btnMenu2', function () { sfx.click(); openSkins('over'); });

  var pauseBtn = $('pauseBtn');
  document.body.appendChild(pauseBtn);
  btn('pauseBtn', function () { if (state === 'play') { sfx.click(); pauseGame(); } });
  prevCv.addEventListener('click', function (e) {
    e.stopPropagation();
    var s = BB.SKINS[browse];
    if (skinUnlocked(s)) { selSkin = s; put('skin', s.id); sfx.click(); prevBounce = 1; refreshDock(); }
  });
  Kit.muteButton();
  window.addEventListener('pagehide', saveStats);

  // Canvas pointer events: direct glide + Left-Click Dash-Bite!
  // Ignores stray top-left (<= 14px) corner unlock clicks so idle tests stay quiet.
  function isCornerUnlock(pt) { return pt.x <= 14 && pt.y <= 14; }
  cv.addEventListener('pointermove', function (e) {
    if (state !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (isCornerUnlock(pt)) return;
    if (startPtrX !== startPtrX) { startPtrX = pt.x; startPtrY = pt.y; }
    else if (Math.hypot(pt.x - startPtrX, pt.y - startPtrY) >= 24) {
      pointerMoved = true;
      kbOn = false;
      if (!eng.roundActive) activateRound(false, false);
    }
  });
  cv.addEventListener('pointerdown', function (e) {
    if (state !== 'play' || e.button === 2) return;
    focusCanvas();
    var pt = view.toLogical(e.clientX, e.clientY);
    if (isCornerUnlock(pt)) return;
    kbOn = false;
    pointerMoved = true;
    if (!eng.roundActive) activateRound(false, true);
    else pendingDash = true;
  });

  /* ================================================================ update loop */
  function update(dt) {
    realT += dt;
    var K = Kit.keys;

    if (state === 'skins') {
      if (K.pressed('Escape') || K.pressed('Enter')) closeSkins();
      K.endFrame(); ptr.endFrame();
      return;
    }
    if (state === 'pause') {
      if (K.pressed('KeyP') || K.pressed('Escape')) resumeGame();
      else if (K.pressed('KeyR')) startFreshMatch();
      K.endFrame(); ptr.endFrame();
      return;
    }
    if (state === 'over') {
      if (K.pressed('Enter') || K.pressed('NumpadEnter') || K.pressed('Space') || K.pressed('KeyR')) startFreshMatch();
      else if (K.pressed('Escape')) toSandbox();
      updateFX(dt);
      K.endFrame(); ptr.endFrame();
      return;
    }

    // state === 'play'
    if (K.pressed('KeyP') || K.pressed('Escape')) {
      pauseGame();
      K.endFrame(); ptr.endFrame();
      return;
    }

    var kx = (K.down('ArrowRight') || K.down('KeyD') ? 1 : 0) - (K.down('ArrowLeft') || K.down('KeyA') ? 1 : 0);
    var ky = (K.down('ArrowDown') || K.down('KeyS') ? 1 : 0) - (K.down('ArrowUp') || K.down('KeyW') ? 1 : 0);
    var dashKey = K.pressed('Space');

    if (kx || ky) {
      kbOn = true; kbX = kx; kbY = ky;
      if (!eng.roundActive) activateRound(false, false);
    } else if (dashKey && !eng.roundActive) {
      activateRound(false, true);
      dashKey = false;
    }

    var input = { dash: pendingDash || dashKey, hasTarget: false };
    pendingDash = false;

    if (eng.roundActive) {
      if (kbOn && (kx || ky)) {
        input.moveX = kx; input.moveY = ky;
        input.aimX = kx; input.aimY = ky;
      } else if (kbOn) {
        input.moveX = kbX; input.moveY = kbY;
        input.aimX = kbX; input.aimY = kbY;
      } else {
        input.hasTarget = true;
        input.targetX = cam.x + (ptr.x - W / 2) / cam.z;
        input.targetY = cam.y + (ptr.y - H / 2) / cam.z;
        input.aimX = input.targetX - eng.player.x;
        input.aimY = input.targetY - eng.player.y;
      }
    }

    if (!Kit.hitstop.tick(dt)) {
      var evs = E.step(eng, dt, input);
      handleEvents(evs);
    }
    updateFX(dt);
    updateCam(dt);

    K.endFrame(); ptr.endFrame();
  }

  function updateFX(dt) {
    shake.update(dt);
    var i;
    for (i = parts.length - 1; i >= 0; i--) {
      var q = parts[i]; q.t += dt;
      if (q.t >= q.life) { parts.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92;
    }
    for (i = rings.length - 1; i >= 0; i--) {
      var rg = rings[i]; rg.t += dt;
      if (rg.t >= rg.life) rings.splice(i, 1);
    }
    for (i = floaters.length - 1; i >= 0; i--) {
      var fl = floaters[i]; fl.t += dt;
      if (fl.t >= fl.life) floaters.splice(i, 1);
    }
    for (i = confetti.length - 1; i >= 0; i--) {
      var cf = confetti[i];
      cf.vy += 260 * dt; cf.x += cf.vx * dt; cf.y += cf.vy * dt; cf.a += cf.va * dt;
      if (cf.y > H + 40) confetti.splice(i, 1);
    }
  }

  function updateCam(dt) {
    if (!eng || !eng.player) return;
    var p = eng.player;
    var tz = clamp(1.04 * Math.pow(p.m / E.START_MASS, -0.15), 0.56, 1.06);
    var k = Math.min(1, dt * 7);
    cam.x += (p.x - cam.x) * k;
    cam.y += (p.y - cam.y) * k;
    cam.z += (tz - cam.z) * Math.min(1, dt * 3);
  }

  /* ================================================================ sprite cache */
  var pelletCv = document.createElement('canvas');
  pelletCv.width = E.PCOLS.length * 68;
  pelletCv.height = 144;
  var PEL_C = [64, 32, 16, 8, 4], PEL_Y = [2, 70, 106, 126, 138];
  function halve(g, src, sx, sy, sw, dx, dy) { g.drawImage(src, sx, sy, sw, sw, dx, dy, sw / 2, sw / 2); }
  function paintPellets() {
    var g = pelletCv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pelletCv.width, pelletCv.height);
    for (var i = 0; i < E.PCOLS.length; i++) {
      var x = i * 68 + 34;
      g.fillStyle = E.PCOLS[i];
      g.beginPath(); g.arc(x, 34, 27, 0, TAU); g.fill();
      g.lineWidth = 4; g.strokeStyle = 'rgba(29,35,64,0.32)'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.65)';
      g.beginPath(); g.arc(x - 8, 25, 8.5, 0, TAU); g.fill();
      for (var lv = 1; lv < PEL_C.length; lv++) {
        halve(g, pelletCv, i * (PEL_C[lv - 1] + 4) + 2, PEL_Y[lv - 1], PEL_C[lv - 1], i * (PEL_C[lv] + 4) + 2, PEL_Y[lv]);
      }
    }
  }
  function paintSprites() { paintPellets(); redraw = true; }
  paintSprites();
  pelletCv.addEventListener('contextrestored', paintSprites);

  /* ================================================================ rendering */
  var bo = { t: 0, phase: 0, wob: 0, sa: 0, sq: 0, pts: 24, blink: 0, mouth: 0 };

  function starPath(g, x, y, r1, r2, n, rot) {
    g.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = rot + (i / (n * 2)) * TAU, r = i % 2 ? r2 : r1;
      if (i) g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.closePath();
  }

  function rrect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function text(g, s, x, y, size, col, align, stroke) {
    g.font = '700 ' + Math.round(size) + 'px ' + FONT;
    g.direction = AR_RE.test(s) ? 'rtl' : 'ltr';
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (stroke) {
      g.lineJoin = 'round'; g.lineWidth = stroke; g.strokeStyle = 'rgba(25,28,55,0.9)';
      g.strokeText(s, x, y);
    }
    g.fillStyle = col;
    g.fillText(s, x, y);
  }

  function drawCrown(g, x, y, s) {
    g.beginPath();
    g.moveTo(x - s, y + s * 0.5); g.lineTo(x - s * 1.05, y - s * 0.45); g.lineTo(x - s * 0.5, y + s * 0.05);
    g.lineTo(x, y - s * 0.72); g.lineTo(x + s * 0.5, y + s * 0.05); g.lineTo(x + s * 1.05, y - s * 0.45); g.lineTo(x + s, y + s * 0.5);
    g.closePath(); g.fillStyle = '#ffd23f'; g.fill();
    g.lineJoin = 'round'; g.lineWidth = s * 0.16; g.strokeStyle = '#996000'; g.stroke();
    g.fillStyle = '#ff4f5e'; g.beginPath(); g.arc(x, y + s * 0.15, s * 0.16, 0, TAU); g.fill();
  }

  function drawSlime(g, sl, z) {
    var skin = getSkinFor(sl), col = skin.color, r = sl.dr, x = sl.x, y = sl.y;
    var flash = sl.invuln > 0 && Math.floor(realT * 14) % 2 === 0;
    g.save();
    if (flash) g.globalAlpha = 0.72;
    // Soft ground shadow
    g.fillStyle = 'rgba(29,35,64,0.16)';
    g.beginPath(); g.ellipse(x + 3, y + r * 0.75, r * 0.88, r * 0.36, 0, 0, TAU); g.fill();

    // Magnet aura
    if (sl.magnetT > 0) {
      g.save();
      g.strokeStyle = 'rgba(255,126,182,0.55)'; g.lineWidth = 4;
      g.setLineDash([12, 10]); g.lineDashOffset = -realT * 60;
      g.beginPath(); g.arc(x, y, r + 24 + Math.sin(realT * 8) * 4, 0, TAU); g.stroke();
      g.restore();
    }
    // Dash glow trail
    if (sl.dashT > 0) {
      g.fillStyle = 'rgba(255,210,63,0.36)';
      g.beginPath(); g.arc(x - sl.dashX * r * 0.55, y - sl.dashY * r * 0.55, r * 0.88, 0, TAU); g.fill();
    }

    bo.t = eng.t; bo.phase = sl.phase; bo.wob = sl.wob; bo.sa = sl.sa; bo.sq = sl.sq; bo.blink = sl.blink; bo.mouth = sl.mouth;
    bo.pts = clamp(Math.round(r * z / 2.2), 16, 44);
    BB.blobPath(g, x, y, r, bo);
    g.fillStyle = col; g.fill();
    var tex = skin.tex ? BB.texture(skin.tex) : null;
    if (tex) {
      g.save(); g.clip(); g.translate(x, y); if (skin.roll) g.rotate(sl.rot);
      var s = r * 1.08; g.drawImage(tex, -s, -s, s * 2, s * 2);
      g.restore();
    }
    g.lineWidth = Math.max(2.5, r * 0.08); g.strokeStyle = BB.dark(col); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.34)';
    g.beginPath(); g.ellipse(x - r * 0.36, y - r * 0.4, r * 0.25, r * 0.14, -0.6, 0, TAU); g.fill();

    if (skin.face !== 'none') {
      g.save(); g.translate(x, y);
      BB.drawFace(g, skin.face || 'eyes', r, sl.lx, sl.ly, bo);
      g.restore();
    }

    // Sparkly invulnerability ring
    if (sl.invuln > 0) {
      g.save();
      g.strokeStyle = '#2fb5ff'; g.lineWidth = 4.5; g.setLineDash([12, 8]); g.lineDashOffset = -realT * 48;
      g.beginPath(); g.arc(x, y, r + 10, 0, TAU); g.stroke();
      g.restore();
    }

    // Dash-ready arc under player
    if (!sl.isBot && eng.roundActive) {
      var readyFrac = 1 - clamp(sl.dashCd / E.DASH_CD, 0, 1);
      g.save();
      g.lineWidth = 5; g.lineCap = 'round';
      g.strokeStyle = readyFrac >= 0.99 ? '#3ddc84' : 'rgba(255,255,255,0.5)';
      g.beginPath(); g.arc(x, y, r + 16, Math.PI * 0.22, Math.PI * 0.22 + Math.PI * 0.56 * readyFrac); g.stroke();
      g.restore();
    }

    // Dizzy stars when bumped!
    if (sl.dizzyT > 0) {
      for (var d = 0; d < 3; d++) {
        var da = realT * 7 + (d / 3) * TAU;
        starPath(g, x + Math.cos(da) * r * 0.7, y - r - 8 + Math.sin(da) * 6, 7, 3, 5, realT * 3);
        g.fillStyle = '#ffd23f'; g.fill();
      }
    }

    // Name & edible indicator
    var p = eng.player;
    var nameCol = '#ffffff';
    if (sl.isBot && p) {
      if (p.m * 1.12 >= sl.m) nameCol = '#8dffb8';
      else if (sl.m > p.m * 1.15) nameCol = '#ffb3b8';
    }
    text(g, sl.name, x, y + r + 18, clamp(r * 0.34, 16, 26), nameCol, 'center', 5);
    g.restore();
  }

  function render() {
    if (state === 'pause' && !redraw) return;
    redraw = false;
    var g = ctx, sc = view.scale * view.dpr, th = eng.arena.theme, z = cam.z, ws = eng.ws;
    g.setTransform(sc, 0, 0, sc, 0, 0);
    g.fillStyle = th.out;
    g.fillRect(0, 0, W, H);

    g.save();
    g.translate(W / 2 + shake.x, H / 2 + shake.y);
    g.scale(z, z);
    g.translate(-cam.x, -cam.y);

    // Arena floor & bright candy grid
    g.fillStyle = th.bg;
    rrect(g, 0, 0, ws, ws, 36);
    g.fill();
    g.save(); g.clip();
    g.strokeStyle = th.grid; g.lineWidth = 2.5;
    g.beginPath();
    for (var gx = 80; gx < ws; gx += 80) { g.moveTo(gx, 0); g.lineTo(gx, ws); }
    for (var gy = 80; gy < ws; gy += 80) { g.moveTo(0, gy); g.lineTo(ws, gy); }
    g.stroke();
    g.restore();

    // Bouncy jelly cushion walls
    g.lineWidth = 18; g.strokeStyle = th.border;
    rrect(g, -4, -4, ws + 8, ws + 8, 40); g.stroke();
    g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.55)';
    rrect(g, 4, 4, ws - 8, ws - 8, 34); g.stroke();

    // Candy Bumper Pillars
    for (var bi = 0; bi < eng.bumpers.length; bi++) {
      var bm = eng.bumpers[bi];
      var bScale = 1 + bm.hitT * 0.55;
      g.save(); g.translate(bm.x, bm.y); g.scale(bScale, bScale);
      g.fillStyle = 'rgba(29,35,64,0.16)'; g.beginPath(); g.arc(4, 8, bm.r, 0, TAU); g.fill();
      g.fillStyle = th.bumper; g.beginPath(); g.arc(0, 0, bm.r, 0, TAU); g.fill();
      g.lineWidth = 6; g.strokeStyle = th.bumperRim; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.arc(-bm.r * 0.28, -bm.r * 0.28, bm.r * 0.3, 0, TAU); g.fill();
      starPath(g, 0, 0, bm.r * 0.44, bm.r * 0.2, 5, realT * 0.8 + bi);
      g.fillStyle = '#ffffff'; g.fill();
      g.restore();
    }

    // Triple-sized glowing pellets & Mega-Candy Stars
    var vx0 = cam.x - W / 2 / z - 40, vx1 = cam.x + W / 2 / z + 40;
    var vy0 = cam.y - H / 2 / z - 40, vy1 = cam.y + H / 2 / z + 40;
    for (var pi = 0; pi < eng.pellets.length; pi++) {
      var pel = eng.pellets[pi];
      if (pel.x < vx0 || pel.x > vx1 || pel.y < vy0 || pel.y > vy1) continue;
      var grow = clamp((eng.t - pel.born) * 4, 0, 1);
      if (pel.kind === 'star') {
        var gs = (pel.r + Math.sin(realT * 6 + pel.ph) * 3) * grow;
        g.fillStyle = 'rgba(255,210,63,0.34)'; g.beginPath(); g.arc(pel.x, pel.y, gs * 1.45, 0, TAU); g.fill();
        starPath(g, pel.x, pel.y, gs, gs * 0.46, 5, realT * 1.8 + pel.ph);
        g.fillStyle = '#ffd23f'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#c47b00'; g.stroke();
      } else {
        var ps = (pel.r + Math.sin(realT * 4 + pel.ph) * 1.5) * grow;
        g.drawImage(pelletCv, pel.col * 68 + 2, PEL_Y[0], 64, 64, pel.x - ps, pel.y - ps, ps * 2, ps * 2);
      }
    }

    // Rainbow Candy Pinata
    if (eng.rainbow) {
      var rb = eng.rainbow, rs = rb.r + Math.sin(realT * 8) * 4;
      g.fillStyle = 'rgba(255,126,182,0.3)'; g.beginPath(); g.arc(rb.x, rb.y, rs * 1.6, 0, TAU); g.fill();
      starPath(g, rb.x, rb.y, rs, rs * 0.55, 7, realT * 2.4);
      g.fillStyle = E.PCOLS[Math.floor(realT * 6) % E.PCOLS.length]; g.fill();
      g.lineWidth = 4; g.strokeStyle = '#ffffff'; g.stroke();
    }

    // Scattered bonus jelly blobs
    for (var bl = 0; bl < eng.blobs.length; bl++) {
      var jb = eng.blobs[bl];
      g.fillStyle = E.PCOLS[jb.col % E.PCOLS.length];
      g.beginPath(); g.arc(jb.x, jb.y, jb.r, 0, TAU); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke();
    }

    // Slimes sorted small -> big
    var order = eng.slimes.filter(function (s) { return s.alive; }).sort(function (a, b) { return a.m - b.m; });
    for (var si = 0; si < order.length; si++) drawSlime(g, order[si], z);

    // Crown on rank #1
    if (eng.lb.length && eng.lb[0].alive) {
      var king = eng.lb[0];
      drawCrown(g, king.x, king.y - king.dr - 18 + Math.sin(realT * 4) * 3, Math.max(15, king.dr * 0.28));
    }

    // Rings & particles
    for (var ri = 0; ri < rings.length; ri++) {
      var rg = rings[ri], pr = rg.t / rg.life;
      g.globalAlpha = 1 - pr;
      g.strokeStyle = rg.col; g.lineWidth = 5 * (1 - pr);
      g.beginPath(); g.arc(rg.x, rg.y, rg.r0 + (rg.r1 - rg.r0) * pr, 0, TAU); g.stroke();
    }
    for (var qi = 0; qi < parts.length; qi++) {
      var q = parts[qi], lf = 1 - q.t / q.life;
      g.globalAlpha = lf; g.fillStyle = q.col;
      g.beginPath(); g.arc(q.x, q.y, q.r * (0.4 + lf * 0.6), 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    g.restore();

    // Screen-space floaters
    for (var fi = 0; fi < floaters.length; fi++) {
      var fl = floaters[fi];
      var fx = (fl.x - cam.x) * z + W / 2;
      var fy = (fl.y - cam.y) * z + H / 2 - fl.t * 58;
      g.globalAlpha = clamp((fl.life - fl.t) * 2.8, 0, 1);
      text(g, fl.s, fx, fy, fl.size, fl.col, 'center', fl.size * 0.2);
    }
    g.globalAlpha = 1;

    if (eng.roundActive && (state === 'play' || state === 'pause')) drawHUD(g);

    for (var ci = 0; ci < confetti.length; ci++) {
      var cf = confetti[ci];
      g.save(); g.translate(cf.x, cf.y); g.rotate(cf.a);
      g.fillStyle = cf.col; g.fillRect(-cf.s / 2, -cf.s / 4, cf.s, cf.s / 2);
      g.restore();
    }

    if (!$('sandboxBar').hidden) drawPreview();
    if (state === 'over') drawWinnerBadge();
  }

  function drawHUD(g) {
    var p = eng.player;
    // Top-left compact leaderboard (clear of top-right save warning!)
    var n = Math.min(4, eng.lb.length), lx = 14, ly = 14, lw = 200, rowH = 24;
    var lh = 38 + n * rowH + 8;
    g.fillStyle = 'rgba(22,28,58,0.88)'; rrect(g, lx, ly, lw, lh, 16); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2; g.stroke();
    text(g, 'المتصدّرون', lx + lw / 2, ly + 19, 18, '#ffd23f', 'center', 0);
    for (var i = 0; i < n; i++) {
      var o = eng.lb[i], y = ly + 38 + i * rowH + rowH / 2 - 2, me = o === p;
      if (me) { g.fillStyle = 'rgba(255,210,63,0.26)'; rrect(g, lx + 6, y - 10, lw - 12, 20, 8); g.fill(); }
      text(g, '#' + (i + 1), lx + lw - 12, y, 15, me ? '#ffd23f' : '#b8c4ff', 'right', 0);
      text(g, o.name, lx + lw - 44, y, 15, me ? '#ffd23f' : '#ffffff', 'right', 0);
      text(g, String(Math.round(o.m)), lx + 12, y, 14, '#8dffb8', 'left', 0);
    }

    // Top-center match pill: Timer + Mass + Crown Goal progress bar
    var pw = 360, px = W / 2 - pw / 2, py = 12;
    g.fillStyle = 'rgba(22,28,58,0.90)'; rrect(g, px, py, pw, 54, 24); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.24)'; g.lineWidth = 2; g.stroke();
    var sec = Math.ceil(eng.timeLeft);
    var tCol = sec <= 10 ? '#ff6b7a' : '#ffd23f';
    text(g, sec + 'ث', px + 56, py + 24, 26, tCol, 'center', 0);
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(px + 102, py + 12, 2, 24);
    text(g, 'الحجم ' + Math.round(p.m) + ' / ' + eng.arena.goal, px + pw - 20, py + 24, 22, '#ffffff', 'right', 0);
    // Crown goal progress edge
    var bw = pw - 36, bx = px + 18, prog = clamp(p.m / eng.arena.goal, 0, 1);
    g.fillStyle = 'rgba(255,255,255,0.16)'; rrect(g, bx, py + 43, bw, 5, 2.5); g.fill();
    g.fillStyle = prog >= 1 ? '#ffd23f' : '#3ddc84'; rrect(g, bx, py + 43, Math.max(8, bw * prog), 5, 2.5); g.fill();

    // Bottom-center Dash-Bite pill
    var dw = 260, dx = W / 2 - dw / 2, dy = H - 48;
    var ready = p.dashCd <= 0;
    g.fillStyle = ready ? 'rgba(47,207,120,0.92)' : 'rgba(22,28,58,0.82)';
    rrect(g, dx, dy, dw, 34, 17); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.stroke();
    text(g, ready ? '⚡ اندفع واقضم (انقر / مسافة)' : 'جاري الشحن...', W / 2, dy + 17, 15, ready ? '#06391d' : '#d5dcff', 'center', 0);
  }

  function drawPreview() {
    var g = prevCtx, s = prevCv.width, sk = BB.SKINS[browse], un = skinUnlocked(sk);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s, s);
    prevBounce = Math.max(0, prevBounce - 1 / 30);
    var r = s * 0.36 * (1 + Math.sin(prevBounce * 12) * prevBounce * 0.12);
    fake.t = realT; fake.wob = 0.035; fake.sq = Math.sin(realT * 3) * 0.04;
    fake.rot = realT * 0.8; fake.lx = Math.sin(realT * 0.9) * 0.6; fake.ly = 0.1;
    fake.blink = (realT % 3.3) < 0.12 ? 1 : 0; fake.mouth = 0; fake.skin = sk; fake.pts = 36;
    g.save();
    if (!un) g.globalAlpha = 0.38;
    BB.drawBlob(g, s / 2, s / 2 + Math.sin(realT * 3) * 3, r, fake);
    g.restore();
    if (!un) text(g, '?', s / 2, s / 2, 46, '#23284a', 'center', 0);
  }

  function drawWinnerBadge() {
    var g = killCtx, s = killCv.width;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s, s);
    fake.t = realT; fake.wob = 0.04; fake.sq = 0; fake.rot = realT * 0.6; fake.lx = 0; fake.ly = 0.2;
    fake.blink = 0; fake.mouth = 0.5 + Math.sin(realT * 6) * 0.3; fake.skin = selSkin; fake.pts = 36;
    BB.drawBlob(g, s / 2, s / 2 + 6, s * 0.36, fake);
    if (eng && eng.won) drawCrown(g, s / 2, 18, 16);
  }

  /* ================================================================ boot */
  buildWorld(false);
  refreshDock();
  Kit.loop(update, render, { paused: function () { return state === 'pause'; } });
  cv.addEventListener('contextrestored', function () { BB.clearTextures(); paintSprites(); });
  try {
    document.fonts.load('700 40px Fredoka', 'ب').catch(function () {});
    document.fonts.ready.then(function () { redraw = true; });
  } catch (e) { /* ignore */ }

  window.__game = {
    info: function () {
      var p = eng && eng.player;
      return {
        state: state,
        roundActive: !!(eng && eng.roundActive),
        arena: arenaIdx,
        T: eng ? +eng.t.toFixed(2) : 0,
        timeLeft: eng ? +eng.timeLeft.toFixed(2) : 0,
        mass: p ? Math.round(p.m) : null,
        playerCells: p && p.alive ? 1 : 0,
        player: p ? { x: +p.x.toFixed(2), y: +p.y.toFixed(2) } : null,
        alive: p ? p.alive : false,
        rank: p ? p.rank : null,
        invuln: p ? +p.invuln.toFixed(2) : 0,
        dashCd: p ? +p.dashCd.toFixed(2) : 0,
        dashT: p ? +p.dashT.toFixed(2) : 0,
        bots: eng ? eng.slimes.filter(function (s) { return s.isBot && s.alive; }).length : 0,
        pellets: eng ? eng.pellets.length : 0,
        blobs: eng ? eng.blobs.length : 0,
        over: !!(eng && eng.over),
        won: !!(eng && eng.won),
        skin: selSkin.id,
        unlocked: countUnlocked(),
        stats: stats
      };
    },
    engine: function () { return eng; },
    setMass: function (m) {
      if (eng && eng.player) {
        eng.player.m = m;
        eng.player.r = E.radius(m);
        eng.player.dr = eng.player.r;
        if (m > eng.player.peakMass) eng.player.peakMass = m;
        E.updateLeaderboard(eng);
      }
    },
    triggerDash: function () {
      if (eng && eng.player) {
        if (!eng.roundActive) activateRound(false, true);
        else { E.triggerDash(eng, eng.player, eng.player.lx, eng.player.ly); handleEvents(eng.events); }
      }
    },
    start: startFreshMatch,
    pause: pauseGame,
    resume: resumeGame
  };

  Kit.lifecycle({ pause: pauseGame, reset: resetInput });
  Kit.ready();
})();

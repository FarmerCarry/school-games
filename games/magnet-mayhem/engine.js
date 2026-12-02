/* Magnet Mayhem (فوضى المغناطيس) — Pure deterministic simulation engine.
 * Zero DOM, zero Kit, zero browser storage. Runs in browser & Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MM = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var ARENA = { x: 86, y: 88, w: 1108, h: 552, r: 44 };
  var MATCH_TIME = 60;
  var DUO_WIN_KOS = 5;
  var MAX_ITEMS = 28;
  var SAVE_VERSION = 1;

  // 4 corner knockout pits
  var PITS = [
    { x: ARENA.x + 56, y: ARENA.y + 56, r: 52 },
    { x: ARENA.x + ARENA.w - 56, y: ARENA.y + 56, r: 52 },
    { x: ARENA.x + 56, y: ARENA.y + ARENA.h - 56, r: 52 },
    { x: ARENA.x + ARENA.w - 56, y: ARENA.y + ARENA.h - 56, r: 52 }
  ];

  // 4 Tesla shock-bumpers arranged for pinball combos toward the corner pits
  var BUMPERS = [
    { x: 378, y: 242, r: 29 },
    { x: 902, y: 242, r: 29 },
    { x: 378, y: 486, r: 29 },
    { x: 902, y: 486, r: 29 }
  ];

  // 6 unlockable magnet hover-bots for «مرآب المغناطيس»
  var SHOP_ITEMS = [
    { id: 'lightning', name: 'مغناطيس البرق', icon: '⚡', cost: 0, main: '#259dff', tipA: '#ff4757', tipB: '#ffd23f' },
    { id: 'donut', name: 'مغناطيس الدونات', icon: '🍩', cost: 40, main: '#ff6eb4', tipA: '#ffd23f', tipB: '#5ce1ff' },
    { id: 'crab', name: 'السلطعون الآلي', icon: '🦀', cost: 80, main: '#ff5247', tipA: '#ff9f1c', tipB: '#ffe066' },
    { id: 'crown', name: 'التاج الذهبي', icon: '👑', cost: 130, main: '#ffbe0b', tipA: '#ff4d6d', tipB: '#fff3a1' },
    { id: 'space', name: 'مغناطيس الفضاء', icon: '🚀', cost: 190, main: '#7a5cff', tipA: '#3cf2ff', tipB: '#ff66c4' },
    { id: 'rainbow', name: 'مغناطيس قوس قزح', icon: '🌈', cost: 260, main: '#2ad984', tipA: '#ff5964', tipB: '#38b6ff' }
  ];

  var WAVE_LABELS = [
    'الموجة 1: إحماء المختبر',
    'الموجة 2: روبوتات سريعة',
    'الموجة 3: السندان الذهبي!',
    'الموجة 4: فوضى المغناطيس!',
    'الموجة 5: العملاق المغناطيسي!'
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function distSq(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; }

  function nextRng(w) {
    w.rng = (w.rng + 0x6D2B79F5) >>> 0;
    var t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function makeBot(id, kind, team, x, y, skin, dda) {
    var isBoss = kind === 'boss';
    var isPlayer = kind === 'p1' || kind === 'p2';
    var maxHp = isBoss ? Math.round(lerp(7, 11, dda)) : (isPlayer ? 4 : (kind === 'rival' ? Math.round(lerp(2, 3, dda)) : 2));
    return {
      id: id,
      kind: kind,
      team: team,
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      r: isBoss ? 54 : (isPlayer ? 34 : 29),
      angle: team === 1 ? Math.PI : 0,
      skin: skin || 0,
      attracting: false,
      wasAttracting: false,
      charge: 0,
      repelPulseT: 0,
      repelCD: 0,
      overchargeT: 0,
      stunT: 0,
      invulnT: isPlayer ? 0.9 : 0.6,
      respawnT: 0,
      hp: maxHp,
      maxHp: maxHp,
      lastHitBy: -1,
      lastHitT: 0,
      squashX: 1,
      squashY: 1,
      expr: 'happy',
      exprT: 0,
      orbitCount: 0,
      orbitPhase: 0,
      aiTimer: 0.25,
      aiHoldT: 0,
      aiDirX: 0,
      aiDirY: 0,
      speedMul: isBoss ? 0.72 : 1.0,
      colorIdx: id % 4
    };
  }

  function findSafeSpawn(w, preferCenter) {
    for (var tries = 0; tries < 14; tries++) {
      var x = preferCenter
        ? (W * 0.5 + (nextRng(w) - 0.5) * 320)
        : (ARENA.x + 125 + nextRng(w) * (ARENA.w - 250));
      var y = preferCenter
        ? (ARENA.y + ARENA.h * 0.5 + (nextRng(w) - 0.5) * 190)
        : (ARENA.y + 115 + nextRng(w) * (ARENA.h - 230));
      var ok = true;
      for (var i = 0; i < PITS.length; i++) {
        if (distSq(x, y, PITS[i].x, PITS[i].y) < 115 * 115) { ok = false; break; }
      }
      if (ok) {
        for (var j = 0; j < BUMPERS.length; j++) {
          if (distSq(x, y, BUMPERS[j].x, BUMPERS[j].y) < 76 * 76) { ok = false; break; }
        }
      }
      if (ok) return { x: x, y: y };
    }
    return { x: W * 0.5, y: ARENA.y + ARENA.h * 0.5 };
  }

  function spawnItem(w, kind, x, y, evs) {
    if (w.items.length >= MAX_ITEMS) {
      // Recycle oldest loose bolt if full
      for (var i = 0; i < w.items.length; i++) {
        if (w.items[i].state === 'loose' && w.items[i].kind === 'bolt') {
          w.items.splice(i, 1);
          break;
        }
      }
      if (w.items.length >= MAX_ITEMS) return null;
    }
    var pos = (x != null && y != null) ? { x: x, y: y } : findSafeSpawn(w, kind === 'anvil' || kind === 'battery');
    var r = kind === 'anvil' ? 23 : (kind === 'battery' ? 19 : (kind === 'gear' ? 17 : 15));
    var item = {
      id: ++w.nextItemId,
      kind: kind,
      x: pos.x,
      y: pos.y,
      vx: (nextRng(w) - 0.5) * 40,
      vy: (nextRng(w) - 0.5) * 40,
      r: r,
      rot: nextRng(w) * Math.PI * 2,
      vrot: (nextRng(w) - 0.5) * 3,
      state: 'loose', // 'loose' | 'orbit' | 'shot'
      ownerId: -1,
      ownerTeam: -1,
      orbitIdx: 0,
      shotLife: 0,
      bounces: 0,
      age: 0
    };
    w.items.push(item);
    if (evs && (kind === 'anvil' || kind === 'battery')) {
      evs.push({ type: 'specialSpawn', kind: kind, x: item.x, y: item.y });
    }
    return item;
  }

  function countRivals(w) {
    var n = 0;
    for (var i = 0; i < w.bots.length; i++) {
      if (w.bots[i].kind === 'rival' || w.bots[i].kind === 'boss') n++;
    }
    return n;
  }

  function spawnRival(w, isBoss, evs) {
    var pos = findSafeSpawn(w, false);
    // Keep initial spawn away from P1
    var p1 = w.bots[0];
    if (p1 && distSq(pos.x, pos.y, p1.x, p1.y) < 230 * 230) {
      pos.x = p1.x < W * 0.5 ? ARENA.x + ARENA.w - 220 : ARENA.x + 220;
      pos.y = p1.y < H * 0.5 ? ARENA.y + ARENA.h - 170 : ARENA.y + 170;
    }
    var bot = makeBot(++w.nextBotId, isBoss ? 'boss' : 'rival', 2, pos.x, pos.y, 0, w.dda);
    bot.speedMul = isBoss ? lerp(0.68, 0.88, w.dda) : lerp(0.76, 1.08, w.dda) * (0.9 + nextRng(w) * 0.22);
    w.bots.push(bot);
    if (isBoss) {
      w.bossActive = true;
      w.bossSpawned = true;
      if (evs) evs.push({ type: 'bossSpawn', x: bot.x, y: bot.y });
    } else if (evs) {
      evs.push({ type: 'rivalSpawn', x: bot.x, y: bot.y });
    }
    return bot;
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 2026) >>> 0;
    var dda = clamp(opts.dda != null ? opts.dda : 0.3, 0, 1);
    var duo = !!opts.duo;
    var demo = !!opts.demo;
    var skin = clamp(opts.skin | 0, 0, SHOP_ITEMS.length - 1);
    var p2Skin = opts.p2Skin != null ? clamp(opts.p2Skin | 0, 0, SHOP_ITEMS.length - 1) : ((skin + 2) % SHOP_ITEMS.length);

    var w = {
      seed: seed,
      rng: seed || 1,
      duo: duo,
      demo: demo,
      dda: dda,
      skin: skin,
      p2Skin: p2Skin,
      time: 0,       // Advances ONLY in active play (not demo)
      animTime: 0,   // Always advances for visual polish (demo + play)
      timeLeft: opts.matchTime || MATCH_TIME,
      score: 0,
      p2Score: 0,
      actions: 0,
      wave: 1,
      kos: 0,
      p1Kos: 0,
      p2Kos: 0,
      duoKos: [0, 0],
      winKos: opts.winKos || DUO_WIN_KOS,
      combo: 0,
      bestCombo: 0,
      comboT: 0,
      bossActive: false,
      bossSpawned: false,
      bossDefeated: false,
      over: false,
      winner: -1,
      result: null,
      nextBotId: 0,
      nextItemId: 0,
      bots: [],
      items: [],
      bumperLit: [0, 0, 0, 0],
      wallFlash: [0, 0, 0, 0], // top, right, bottom, left
      itemSpawnT: 0.9,
      specialSpawnT: duo ? 5.0 : 9.5,
      waveBannerT: demo ? 0 : 2.2
    };

    // Spawn player(s)
    if (duo) {
      w.bots.push(makeBot(++w.nextBotId, 'p1', 0, 320, ARENA.y + ARENA.h * 0.5, skin, dda));
      w.bots.push(makeBot(++w.nextBotId, 'p2', 1, W - 320, ARENA.y + ARENA.h * 0.5, p2Skin, dda));
      // 2 chaotic mini-bots
      var mb1 = makeBot(++w.nextBotId, 'rival', 2, W * 0.5, ARENA.y + 130, 0, 0.45);
      var mb2 = makeBot(++w.nextBotId, 'rival', 2, W * 0.5, ARENA.y + ARENA.h - 130, 0, 0.45);
      w.bots.push(mb1, mb2);
    } else if (demo) {
      var d1 = makeBot(++w.nextBotId, 'p1', 0, 420, ARENA.y + ARENA.h * 0.5, skin, 0.5);
      var d2 = makeBot(++w.nextBotId, 'rival', 2, W - 420, ARENA.y + ARENA.h * 0.5 - 70, 0, 0.5);
      var d3 = makeBot(++w.nextBotId, 'rival', 2, W * 0.5 + 90, ARENA.y + ARENA.h * 0.5 + 110, 0, 0.5);
      w.bots.push(d1, d2, d3);
    } else {
      w.bots.push(makeBot(++w.nextBotId, 'p1', 0, W * 0.5 - 170, ARENA.y + ARENA.h * 0.5, skin, dda));
      // Wave 1 starts with 2 cheeky rival bots
      spawnRival(w, false, null);
      spawnRival(w, false, null);
    }

    // Seed starting field of bolts, golden gears, and spring-nuts
    var startKinds = ['bolt', 'bolt', 'gear', 'nut', 'bolt', 'gear', 'nut', 'bolt', 'bolt', 'gear'];
    for (var i = 0; i < startKinds.length; i++) {
      spawnItem(w, startKinds[i], null, null, null);
    }
    if (duo) {
      spawnItem(w, 'anvil', W * 0.5, ARENA.y + ARENA.h * 0.5, null);
    }
    return w;
  }

  function botById(w, id) {
    for (var i = 0; i < w.bots.length; i++) if (w.bots[i].id === id) return w.bots[i];
    return null;
  }

  function nearestEnemy(w, bot) {
    var best = null, bestD = 1e9;
    for (var i = 0; i < w.bots.length; i++) {
      var o = w.bots[i];
      if (o.id === bot.id || o.respawnT > 0) continue;
      if (o.team === bot.team) continue;
      var d = distSq(bot.x, bot.y, o.x, o.y);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  function triggerRepel(w, bot, evs) {
    if (bot.repelCD > 0 || bot.respawnT > 0) return false;
    var charge = Math.max(0.28, bot.charge);
    var over = bot.overchargeT > 0;
    var powerMul = (0.85 + charge * 0.45) * (over ? 1.38 : 1.0);
    bot.repelPulseT = 0.36;
    bot.repelCD = 0.16;
    bot.charge = 0;
    bot.squashX = 1.26;
    bot.squashY = 0.78;
    bot.expr = 'cheer';
    bot.exprT = 0.32;

    // Launch every orbiting metal piece outward with soft aim assist toward nearest rival!
    var target = nearestEnemy(w, bot);
    var launched = 0;
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.state !== 'orbit' || it.ownerId !== bot.id) continue;
      launched++;
      var dx = it.x - bot.x, dy = it.y - bot.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / d, uy = dy / d;

      // Soft aim-assist toward nearest enemy so shots feel punchy & accurate!
      if (target) {
        var tx = target.x - bot.x, ty = target.y - bot.y;
        var td = Math.sqrt(tx * tx + ty * ty) || 1;
        var aimWeight = (bot.kind === 'p1' && !w.duo) ? lerp(0.74, 0.56, w.dda) : 0.58;
        // Spread slightly by orbit index so multi-item bursts fan nicely
        var fan = ((launched - 1) - (bot.orbitCount - 1) * 0.5) * 0.18;
        var tAng = Math.atan2(ty / td, tx / td) + fan;
        var ax = Math.cos(tAng), ay = Math.sin(tAng);
        var bx = ux * (1 - aimWeight) + ax * aimWeight;
        var by = uy * (1 - aimWeight) + ay * aimWeight;
        var bl = Math.sqrt(bx * bx + by * by) || 1;
        ux = bx / bl;
        uy = by / bl;
      }

      var spd = (it.kind === 'anvil' ? 740 : 860) * powerMul;
      it.state = 'shot';
      it.ownerTeam = bot.team;
      it.vx = ux * spd;
      it.vy = uy * spd;
      it.vrot = (launched % 2 === 0 ? 1 : -1) * 16;
      it.shotLife = 1.65;
      it.bounces = 0;
      it.x = bot.x + ux * (bot.r + it.r + 6);
      it.y = bot.y + uy * (bot.r + it.r + 6);
    }
    bot.orbitCount = 0;

    // Close-range Polarity-Snap magnetic shockwave shoves nearby bots!
    var waveR = (over ? 225 : 178) + bot.r;
    for (var j = 0; j < w.bots.length; j++) {
      var o = w.bots[j];
      if (o.id === bot.id || o.team === bot.team || o.respawnT > 0 || o.invulnT > 0) continue;
      var ox = o.x - bot.x, oy = o.y - bot.y;
      var od = Math.sqrt(ox * ox + oy * oy) || 0.001;
      if (od < waveR + o.r) {
        var falloff = clamp(1 - (od / (waveR + o.r)) * 0.55, 0.35, 1);
        var push = (o.kind === 'boss' ? 360 : 540) * powerMul * falloff;
        o.vx += (ox / od) * push;
        o.vy += (oy / od) * push;
        o.stunT = Math.max(o.stunT, o.kind === 'boss' ? 0.28 : 0.5);
        o.squashX = 0.8;
        o.squashY = 1.24;
        o.expr = 'zap';
        o.exprT = 0.4;
        if (bot.team === 0 || bot.team === 1) {
          o.lastHitBy = bot.team;
          o.lastHitT = 3.5;
        }
        evs.push({ type: 'bonk', by: bot.team, target: o.kind, x: o.x, y: o.y, power: clamp(falloff, 0.4, 1), wave: true });
      }
    }

    evs.push({ type: 'repel', by: bot.team, x: bot.x, y: bot.y, count: launched, power: clamp(powerMul * 0.65, 0.35, 1), over: over });
    return true;
  }

  function awardPoints(w, team, pts, countCombo) {
    if (countCombo) {
      w.combo++;
      w.comboT = 4.2;
      if (w.combo > w.bestCombo) w.bestCombo = w.combo;
    }
    var mult = team === 0 ? Math.min(4, 1 + Math.floor(w.combo / 3) * 0.5) : 1;
    var total = Math.round(pts * mult);
    if (team === 0) w.score += total;
    else if (team === 1) w.p2Score += total;
    return total;
  }

  function handleKO(w, bot, pitHit, evs) {
    if (bot.respawnT > 0) return;
    var killer = (bot.lastHitT > 0 && (bot.lastHitBy === 0 || bot.lastHitBy === 1)) ? bot.lastHitBy : -1;

    // Release any orbiting items back into the arena
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.ownerId === bot.id && it.state === 'orbit') {
        it.state = 'loose';
        it.ownerId = -1;
        it.ownerTeam = -1;
        it.vx = (nextRng(w) - 0.5) * 260;
        it.vy = (nextRng(w) - 0.5) * 260;
      }
    }
    bot.orbitCount = 0;
    bot.attracting = false;
    bot.charge = 0;

    var kx = bot.x, ky = bot.y;

    if (w.duo) {
      if (bot.kind === 'p1' || bot.kind === 'p2') {
        var scorer = bot.kind === 'p1' ? 1 : 0;
        w.duoKos[scorer]++;
        awardPoints(w, scorer, pitHit ? 200 : 140, false);
        bot.respawnT = 1.0;
        bot.vx = 0; bot.vy = 0;
        evs.push({ type: 'ko', by: scorer, victim: bot.kind, x: kx, y: ky, pit: pitHit, pts: pitHit ? 200 : 140 });
        if (w.duoKos[scorer] >= w.winKos) {
          finishMatch(w, evs);
        }
      } else {
        // Chaotic mini-bot KO in duo gives bonus points to killer
        var pts = killer !== -1 ? awardPoints(w, killer, 80, false) : 0;
        bot.respawnT = 2.4;
        bot.vx = 0; bot.vy = 0;
        evs.push({ type: 'ko', by: killer, victim: 'rival', x: kx, y: ky, pit: pitHit, pts: pts });
      }
      return;
    }

    // Solo or Demo mode
    if (bot.kind === 'p1') {
      if (!w.demo) {
        w.combo = 0;
        w.comboT = 0;
      }
      bot.respawnT = 0.9;
      bot.vx = 0; bot.vy = 0;
      evs.push({ type: 'playerKO', x: kx, y: ky, pit: pitHit });
      return;
    }

    // Rival or Boss KO!
    var isBoss = bot.kind === 'boss';
    var basePts = isBoss ? 500 : (pitHit ? 180 : 120);
    var earned = (!w.demo && (killer === 0 || !w.duo)) ? awardPoints(w, 0, basePts, true) : 0;
    w.kos++;
    if (isBoss) {
      w.bossActive = false;
      w.bossDefeated = true;
    }
    evs.push({ type: 'ko', by: 0, victim: bot.kind, boss: isBoss, x: kx, y: ky, pit: pitHit, pts: earned, combo: w.combo });

    // Remove rival from list (wave manager respawns fresh waves!)
    for (var bi = 0; bi < w.bots.length; bi++) {
      if (w.bots[bi].id === bot.id) {
        w.bots.splice(bi, 1);
        break;
      }
    }

    // Drop celebratory golden gear(s) on KO
    spawnItem(w, 'gear', clamp(kx, ARENA.x + 120, ARENA.x + ARENA.w - 120), clamp(ky, ARENA.y + 120, ARENA.y + ARENA.h - 120), null);
    if (isBoss) {
      spawnItem(w, 'gear', W * 0.5 - 50, H * 0.5, null);
      spawnItem(w, 'gear', W * 0.5 + 50, H * 0.5, null);
    }
  }

  function updateWaves(w, evs) {
    if (w.duo) return;
    if (w.demo) {
      if (countRivals(w) < 2) spawnRival(w, false, null);
      return;
    }
    var elapsed = MATCH_TIME - w.timeLeft;
    var targetWave = 1;
    if (elapsed >= 44 || w.kos >= 12) targetWave = 5;
    else if (elapsed >= 32 || w.kos >= 8) targetWave = 4;
    else if (elapsed >= 20 || w.kos >= 5) targetWave = 3;
    else if (elapsed >= 10 || w.kos >= 2) targetWave = 2;

    if (targetWave > w.wave) {
      w.wave = targetWave;
      w.waveBannerT = 2.4;
      awardPoints(w, 0, 120, false);
      evs.push({ type: 'wave', wave: w.wave, label: WAVE_LABELS[w.wave - 1] });
    }

    var desired = w.wave === 1 ? 2 : (w.wave === 2 ? 3 : (w.wave === 3 ? 3 : (w.wave === 4 ? 4 : 3)));
    if (w.wave === 5 && !w.bossSpawned) {
      spawnRival(w, true, evs);
    }
    while (countRivals(w) < desired) {
      spawnRival(w, false, evs);
    }
  }

  function decideBotAI(w, bot, dt) {
    bot.aiTimer -= dt;
    var target = nearestEnemy(w, bot);
    var res = { mx: bot.aiDirX, my: bot.aiDirY, attract: false, release: false };

    if (bot.aiHoldT > 0) {
      bot.aiHoldT -= dt;
      res.attract = true;
      if (bot.aiHoldT <= 0 || bot.orbitCount >= (bot.kind === 'boss' ? 5 : 3)) {
        res.attract = false;
        res.release = true;
      }
    }

    if (bot.aiTimer <= 0) {
      var skill = w.demo ? 0.55 : w.dda;
      bot.aiTimer = lerp(0.42, 0.16, skill) * (0.75 + nextRng(w) * 0.55);

      // Avoid pits smartly
      var avoidX = 0, avoidY = 0;
      for (var pi = 0; pi < PITS.length; pi++) {
        var p = PITS[pi];
        var pdx = bot.x - p.x, pdy = bot.y - p.y;
        var pd = Math.sqrt(pdx * pdx + pdy * pdy) || 1;
        if (pd < p.r + 95) {
          avoidX += (pdx / pd) * 1.4;
          avoidY += (pdy / pd) * 1.4;
        }
      }

      if (avoidX !== 0 || avoidY !== 0) {
        bot.aiDirX = avoidX;
        bot.aiDirY = avoidY;
      } else if (bot.orbitCount < 2 && w.items.length > 0) {
        // Seek nearest loose metal item
        var bestIt = null, bestD = 1e9;
        for (var i = 0; i < w.items.length; i++) {
          var it = w.items[i];
          if (it.state !== 'loose') continue;
          var d = distSq(bot.x, bot.y, it.x, it.y);
          if (d < bestD) { bestD = d; bestIt = it; }
        }
        if (bestIt) {
          bot.aiDirX = bestIt.x - bot.x;
          bot.aiDirY = bestIt.y - bot.y;
          if (bestD < 190 * 190 && bot.aiHoldT <= 0 && nextRng(w) < lerp(0.45, 0.85, skill)) {
            bot.aiHoldT = lerp(0.55, 0.95, nextRng(w));
          }
        }
      } else if (target) {
        bot.aiDirX = target.x - bot.x + (nextRng(w) - 0.5) * 120;
        bot.aiDirY = target.y - bot.y + (nextRng(w) - 0.5) * 120;
        var td = distSq(bot.x, bot.y, target.x, target.y);
        if (td < 320 * 320 && bot.orbitCount > 0 && bot.aiHoldT <= 0) {
          res.release = true;
        } else if (bot.aiHoldT <= 0 && nextRng(w) < 0.35) {
          bot.aiHoldT = 0.55;
        }
      } else {
        bot.aiDirX = W * 0.5 - bot.x;
        bot.aiDirY = H * 0.5 - bot.y;
      }

      var len = Math.sqrt(bot.aiDirX * bot.aiDirX + bot.aiDirY * bot.aiDirY) || 1;
      bot.aiDirX /= len;
      bot.aiDirY /= len;
      res.mx = bot.aiDirX;
      res.my = bot.aiDirY;
    }

    return res;
  }

  function stepBot(w, bot, ctrl, dt, evs) {
    if (bot.respawnT > 0) {
      bot.respawnT = Math.max(0, bot.respawnT - dt);
      if (bot.respawnT <= 0) {
        var sp = bot.kind === 'p1'
          ? { x: w.duo ? 320 : W * 0.5, y: ARENA.y + ARENA.h * 0.5 }
          : (bot.kind === 'p2' ? { x: W - 320, y: ARENA.y + ARENA.h * 0.5 } : findSafeSpawn(w, false));
        bot.x = sp.x;
        bot.y = sp.y;
        bot.vx = 0;
        bot.vy = 0;
        bot.hp = bot.maxHp;
        bot.stunT = 0;
        bot.invulnT = 1.4;
        bot.lastHitBy = -1;
        bot.lastHitT = 0;
        bot.squashX = 1.25;
        bot.squashY = 0.78;
        evs.push({ type: 'respawn', kind: bot.kind, x: bot.x, y: bot.y });
      }
      return;
    }

    bot.repelPulseT = Math.max(0, bot.repelPulseT - dt);
    bot.repelCD = Math.max(0, bot.repelCD - dt);
    bot.overchargeT = Math.max(0, bot.overchargeT - dt);
    bot.stunT = Math.max(0, bot.stunT - dt);
    bot.invulnT = Math.max(0, bot.invulnT - dt);
    bot.lastHitT = Math.max(0, bot.lastHitT - dt);
    if (bot.exprT > 0) {
      bot.exprT -= dt;
      if (bot.exprT <= 0) bot.expr = 'happy';
    }
    bot.squashX = lerp(bot.squashX, 1, Math.min(1, dt * 11));
    bot.squashY = lerp(bot.squashY, 1, Math.min(1, dt * 11));
    bot.orbitPhase += dt * (bot.overchargeT > 0 ? 6.6 : 4.6);

    // Handle attract / polarity-snap repel state
    var wantAttract = !!ctrl.attract && bot.stunT <= 0.15;
    if (wantAttract) {
      bot.attracting = true;
      bot.charge = clamp(bot.charge + dt * 1.45, 0, 1);
      bot.expr = 'charge';
      bot.exprT = 0.1;
    } else {
      if (bot.wasAttracting || ctrl.release) {
        triggerRepel(w, bot, evs);
      }
      bot.attracting = false;
      bot.charge = Math.max(0, bot.charge - dt * 2.5);
    }
    bot.wasAttracting = wantAttract;

    // Movement acceleration
    var mx = ctrl.mx || 0, my = ctrl.my || 0;
    var ml = Math.sqrt(mx * mx + my * my);
    if (ml > 1) { mx /= ml; my /= ml; }

    var overMul = bot.overchargeT > 0 ? 1.24 : 1.0;
    var attractSlow = bot.attracting ? 0.88 : 1.0;
    var baseAccel = (bot.kind === 'p1' || bot.kind === 'p2' ? 1950 : 1280) * bot.speedMul * overMul * attractSlow;
    var controlFactor = bot.stunT > 0 ? 0.25 : 1.0;

    bot.vx += mx * baseAccel * controlFactor * dt;
    bot.vy += my * baseAccel * controlFactor * dt;

    // Smooth hover friction (lower when stunned so knockback glides dramatically!)
    var drag = bot.stunT > 0 ? 0.968 : 0.895;
    var dragPow = Math.pow(drag, dt * 60);
    bot.vx *= dragPow;
    bot.vy *= dragPow;

    // Gentle safety curb around corner pits when NOT stunned (forgiving for 5yo players!)
    if (bot.stunT <= 0.05) {
      for (var pi = 0; pi < PITS.length; pi++) {
        var pit = PITS[pi];
        var pdx = bot.x - pit.x, pdy = bot.y - pit.y;
        var pd = Math.sqrt(pdx * pdx + pdy * pdy) || 1;
        var safeR = pit.r + bot.r + 10;
        if (pd < safeR) {
          var pushCurb = (1 - pd / safeR) * 620 * dt;
          bot.vx += (pdx / pd) * pushCurb;
          bot.vy += (pdy / pd) * pushCurb;
        }
      }
    }

    // Clamp max velocity
    var maxV = bot.stunT > 0 ? 960 : (460 * bot.speedMul * overMul);
    var curV = Math.sqrt(bot.vx * bot.vx + bot.vy * bot.vy);
    if (curV > maxV) {
      bot.vx = (bot.vx / curV) * maxV;
      bot.vy = (bot.vy / curV) * maxV;
    }

    bot.x += bot.vx * dt;
    bot.y += bot.vy * dt;

    // Smooth facing angle
    if (ml > 0.15) {
      var wantAng = Math.atan2(my, mx);
      var diff = wantAng - bot.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.angle += diff * Math.min(1, dt * 14);
    } else if (curV > 60) {
      var vAng = Math.atan2(bot.vy, bot.vx);
      var vdiff = vAng - bot.angle;
      while (vdiff > Math.PI) vdiff -= Math.PI * 2;
      while (vdiff < -Math.PI) vdiff += Math.PI * 2;
      bot.angle += vdiff * Math.min(1, dt * 8);
    }

    // Springy coil walls!
    var minX = ARENA.x + bot.r, maxX = ARENA.x + ARENA.w - bot.r;
    var minY = ARENA.y + bot.r, maxY = ARENA.y + ARENA.h - bot.r;
    var bounce = bot.stunT > 0 ? 0.92 : 0.72;
    if (bot.x < minX) {
      bot.x = minX;
      bot.vx = Math.abs(bot.vx) * bounce + (bot.stunT > 0 ? 80 : 30);
      w.wallFlash[3] = 1;
      bot.squashX = 0.8; bot.squashY = 1.22;
      if (Math.abs(bot.vx) > 200) evs.push({ type: 'wall', x: ARENA.x, y: bot.y });
    } else if (bot.x > maxX) {
      bot.x = maxX;
      bot.vx = -Math.abs(bot.vx) * bounce - (bot.stunT > 0 ? 80 : 30);
      w.wallFlash[1] = 1;
      bot.squashX = 0.8; bot.squashY = 1.22;
      if (Math.abs(bot.vx) > 200) evs.push({ type: 'wall', x: ARENA.x + ARENA.w, y: bot.y });
    }
    if (bot.y < minY) {
      bot.y = minY;
      bot.vy = Math.abs(bot.vy) * bounce + (bot.stunT > 0 ? 80 : 30);
      w.wallFlash[0] = 1;
      bot.squashX = 1.22; bot.squashY = 0.8;
      if (Math.abs(bot.vy) > 200) evs.push({ type: 'wall', x: bot.x, y: ARENA.y });
    } else if (bot.y > maxY) {
      bot.y = maxY;
      bot.vy = -Math.abs(bot.vy) * bounce - (bot.stunT > 0 ? 80 : 30);
      w.wallFlash[2] = 1;
      bot.squashX = 1.22; bot.squashY = 0.8;
      if (Math.abs(bot.vy) > 200) evs.push({ type: 'wall', x: bot.x, y: ARENA.y + ARENA.h });
    }

    // Shock-bumper collisions!
    for (var bi = 0; bi < BUMPERS.length; bi++) {
      var bmp = BUMPERS[bi];
      var bdx = bot.x - bmp.x, bdy = bot.y - bmp.y;
      var bd = Math.sqrt(bdx * bdx + bdy * bdy) || 0.001;
      var minD = bot.r + bmp.r;
      if (bd < minD) {
        var nx = bdx / bd, ny = bdy / bd;
        bot.x = bmp.x + nx * (minD + 2);
        bot.y = bmp.y + ny * (minD + 2);
        var bSpeed = Math.max(bot.stunT > 0 ? 640 : 460, Math.sqrt(bot.vx * bot.vx + bot.vy * bot.vy) * 1.15);
        bot.vx = nx * bSpeed;
        bot.vy = ny * bSpeed;
        bot.squashX = 0.78;
        bot.squashY = 1.25;
        w.bumperLit[bi] = 1.0;

        // If rival was knocked into a shock-bumper, deal bonus zap damage & points!
        if (bot.stunT > 0 && bot.invulnT <= 0 && bot.lastHitT > 0 && (bot.lastHitBy === 0 || bot.lastHitBy === 1)) {
          bot.hp--;
          bot.expr = 'zap';
          bot.exprT = 0.45;
          var bPts = !w.demo ? awardPoints(w, bot.lastHitBy, 40, false) : 0;
          evs.push({ type: 'bumper', by: bot.lastHitBy, x: bmp.x, y: bmp.y, zap: true, pts: bPts });
          if (bot.hp <= 0) {
            handleKO(w, bot, false, evs);
            return;
          }
        } else {
          evs.push({ type: 'bumper', by: -1, x: bmp.x, y: bmp.y, zap: false, pts: 0 });
        }
      }
    }

    // Corner knockout pit check!
    if (bot.invulnT <= 0) {
      for (var ki = 0; ki < PITS.length; ki++) {
        var kp = PITS[ki];
        var kdx = bot.x - kp.x, kdy = bot.y - kp.y;
        var kd = Math.sqrt(kdx * kdx + kdy * kdy);
        var fallR = bot.stunT > 0 ? (kp.r + bot.r * 0.28) : (kp.r * 0.72);
        if (kd < fallR) {
          handleKO(w, bot, true, evs);
          return;
        }
      }
    }
  }

  function collideBots(w, evs) {
    for (var i = 0; i < w.bots.length; i++) {
      var a = w.bots[i];
      if (a.respawnT > 0) continue;
      for (var j = i + 1; j < w.bots.length; j++) {
        var b = w.bots[j];
        if (b.respawnT > 0) continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 0.001;
        var minD = a.r + b.r;
        if (d < minD) {
          var nx = dx / d, ny = dy / d;
          var ov = (minD - d) * 0.5;
          a.x -= nx * ov; a.y -= ny * ov;
          b.x += nx * ov; b.y += ny * ov;

          var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
          var rel = rvx * nx + rvy * ny;
          if (rel < 0) {
            var massA = a.kind === 'boss' ? 2.4 : 1.0;
            var massB = b.kind === 'boss' ? 2.4 : 1.0;
            var imp = (-rel * 0.95 + 150);
            a.vx -= nx * imp * (massB / (massA + massB));
            a.vy -= ny * imp * (massB / (massA + massB));
            b.vx += nx * imp * (massA / (massA + massB));
            b.vy += ny * imp * (massA / (massA + massB));
            a.squashX = b.squashX = 0.84;
            a.squashY = b.squashY = 1.18;
            if (a.team === 0 || a.team === 1) { b.lastHitBy = a.team; b.lastHitT = 2.5; }
            if (b.team === 0 || b.team === 1) { a.lastHitBy = b.team; a.lastHitT = 2.5; }
            evs.push({ type: 'bump', x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });
          }
        }
      }
    }
  }

  function stepItems(w, dt, evs) {
    // Re-index orbiting counts per bot
    for (var bi = 0; bi < w.bots.length; bi++) w.bots[bi].orbitCount = 0;
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.state === 'orbit') {
        var own = botById(w, it.ownerId);
        if (!own || own.respawnT > 0) {
          it.state = 'loose';
          it.ownerId = -1;
          it.ownerTeam = -1;
        } else {
          it.orbitIdx = own.orbitCount++;
        }
      }
    }

    for (var idx = w.items.length - 1; idx >= 0; idx--) {
      var item = w.items[idx];
      item.age += dt;
      item.rot += item.vrot * dt;

      if (item.state === 'orbit') {
        var owner = botById(w, item.ownerId);
        if (!owner) { item.state = 'loose'; continue; }
        var total = Math.max(1, owner.orbitCount);
        var ang = owner.orbitPhase + (item.orbitIdx / total) * Math.PI * 2;
        var orbitR = owner.r + 24 + (item.orbitIdx % 2) * 8;
        var tx = owner.x + Math.cos(ang) * orbitR;
        var ty = owner.y + Math.sin(ang) * orbitR;
        item.x = lerp(item.x, tx, Math.min(1, dt * 18));
        item.y = lerp(item.y, ty, Math.min(1, dt * 18));
        item.vx = 0; item.vy = 0;

        // Orbiting shield brushes nearby enemies with gentle knockback!
        for (var k = 0; k < w.bots.length; k++) {
          var foe = w.bots[k];
          if (foe.team === owner.team || foe.respawnT > 0 || foe.invulnT > 0) continue;
          var fdx = foe.x - item.x, fdy = foe.y - item.y;
          var fd = Math.sqrt(fdx * fdx + fdy * fdy) || 0.001;
          if (fd < foe.r + item.r) {
            var push = item.kind === 'anvil' ? 380 : 250;
            foe.vx += (fdx / fd) * push;
            foe.vy += (fdy / fd) * push;
            foe.stunT = Math.max(foe.stunT, 0.25);
            if (owner.team === 0 || owner.team === 1) { foe.lastHitBy = owner.team; foe.lastHitT = 3.0; }
            evs.push({ type: 'bonk', by: owner.team, target: foe.kind, x: item.x, y: item.y, power: 0.45 });
          }
        }
        continue;
      }

      if (item.state === 'loose') {
        // Magnetic attraction from any attracting bot!
        var grabbed = false;
        for (var ai = 0; ai < w.bots.length; ai++) {
          var b = w.bots[ai];
          if (b.respawnT > 0) continue;
          var maxOrbit = b.overchargeT > 0 ? 8 : (b.kind === 'boss' ? 6 : 6);
          var isBatt = item.kind === 'battery';

          var adx = b.x - item.x, ady = b.y - item.y;
          var ad = Math.sqrt(adx * adx + ady * ady) || 0.001;
          var attractR = (b.overchargeT > 0 ? 290 : 235) + (b.kind === 'p1' && !w.duo ? lerp(42, 0, w.dda) : 0);

          if (b.attracting && (isBatt || b.orbitCount < maxOrbit) && ad < attractR) {
            var pull = (1 - ad / attractR) * 1450 + 620;
            item.vx += (adx / ad) * pull * dt;
            item.vy += (ady / ad) * pull * dt;
          }

          // Snap into orbit (or consume battery!) when close
          var snapR = b.r + item.r + (b.attracting ? 34 : (isBatt ? 10 : 0));
          if (ad < snapR && (b.attracting || isBatt)) {
            if (isBatt) {
              b.overchargeT = 7.5;
              b.squashX = 1.28; b.squashY = 0.76;
              b.expr = 'cheer'; b.exprT = 0.6;
              var bp = (!w.demo && (b.team === 0 || b.team === 1)) ? awardPoints(w, b.team, 60, false) : 0;
              evs.push({ type: 'overcharge', by: b.team, x: b.x, y: b.y, pts: bp });
              w.items.splice(idx, 1);
              grabbed = true;
              break;
            } else if (b.orbitCount < maxOrbit) {
              item.state = 'orbit';
              item.ownerId = b.id;
              item.ownerTeam = b.team;
              item.orbitIdx = b.orbitCount++;
              if (item.kind === 'gear' && !w.demo && (b.team === 0 || b.team === 1)) {
                var gp = awardPoints(w, b.team, 30, false);
                evs.push({ type: 'gear', by: b.team, x: item.x, y: item.y, pts: gp });
              } else {
                evs.push({ type: 'grab', by: b.team, kind: item.kind, x: item.x, y: item.y });
              }
              grabbed = true;
              break;
            }
          }
        }
        if (grabbed) continue;

        item.vx *= Math.pow(0.92, dt * 60);
        item.vy *= Math.pow(0.92, dt * 60);
      } else if (item.state === 'shot') {
        item.shotLife -= dt;
        item.vx *= Math.pow(0.992, dt * 60);
        item.vy *= Math.pow(0.992, dt * 60);
        var sp = Math.sqrt(item.vx * item.vx + item.vy * item.vy);
        if (item.shotLife <= 0 || sp < 140) {
          item.state = 'loose';
          item.ownerId = -1;
          item.ownerTeam = -1;
        }
      }

      item.x += item.vx * dt;
      item.y += item.vy * dt;

      // Arena walls bounce
      var rest = item.kind === 'nut' ? 1.04 : 0.84;
      if (item.x - item.r < ARENA.x) { item.x = ARENA.x + item.r; item.vx = Math.abs(item.vx) * rest; item.bounces++; }
      if (item.x + item.r > ARENA.x + ARENA.w) { item.x = ARENA.x + ARENA.w - item.r; item.vx = -Math.abs(item.vx) * rest; item.bounces++; }
      if (item.y - item.r < ARENA.y) { item.y = ARENA.y + item.r; item.vy = Math.abs(item.vy) * rest; item.bounces++; }
      if (item.y + item.r > ARENA.y + ARENA.h) { item.y = ARENA.y + ARENA.h - item.r; item.vy = -Math.abs(item.vy) * rest; item.bounces++; }

      // Bumper deflection for shot items
      for (var bm = 0; bm < BUMPERS.length; bm++) {
        var bmp = BUMPERS[bm];
        var bdx = item.x - bmp.x, bdy = item.y - bmp.y;
        var bd = Math.sqrt(bdx * bdx + bdy * bdy) || 0.001;
        if (bd < item.r + bmp.r) {
          var bnx = bdx / bd, bny = bdy / bd;
          item.x = bmp.x + bnx * (item.r + bmp.r + 1);
          item.y = bmp.y + bny * (item.r + bmp.r + 1);
          var cur = Math.max(360, Math.sqrt(item.vx * item.vx + item.vy * item.vy));
          item.vx = bnx * cur;
          item.vy = bny * cur;
          w.bumperLit[bm] = Math.max(w.bumperLit[bm], 0.7);
        }
      }

      // Shot projectile hitting rival bots!
      if (item.state === 'shot') {
        var hitBot = false;
        for (var ti = 0; ti < w.bots.length; ti++) {
          var victim = w.bots[ti];
          if (victim.respawnT > 0 || victim.invulnT > 0) continue;
          if (victim.team === item.ownerTeam) continue;
          var vdx = victim.x - item.x, vdy = victim.y - item.y;
          var vd = Math.sqrt(vdx * vdx + vdy * vdy) || 0.001;
          if (vd < victim.r + item.r + 3) {
            var spMag = Math.sqrt(item.vx * item.vx + item.vy * item.vy) || 1;
            var ix = item.vx / spMag, iy = item.vy / spMag;
            var heavy = item.kind === 'anvil';
            var kb = (heavy ? 760 : (item.kind === 'nut' ? 580 : 510)) * (victim.kind === 'boss' ? 0.52 : 1.0);
            victim.vx += ix * kb;
            victim.vy += iy * kb;
            victim.stunT = Math.max(victim.stunT, heavy ? 0.85 : (victim.kind === 'boss' ? 0.32 : 0.56));
            victim.squashX = 0.74;
            victim.squashY = 1.3;
            victim.expr = 'zap';
            victim.exprT = 0.45;
            victim.hp -= heavy ? 2 : 1;

            if (item.ownerTeam === 0 || item.ownerTeam === 1) {
              victim.lastHitBy = item.ownerTeam;
              victim.lastHitT = 3.8;
            }

            var bonkBase = heavy ? 80 : (item.kind === 'gear' ? 40 : (item.kind === 'nut' ? 35 : 25));
            var bonkPts = (!w.demo && (item.ownerTeam === 0 || item.ownerTeam === 1))
              ? awardPoints(w, item.ownerTeam, bonkBase, true)
              : 0;
            evs.push({
              type: 'bonk',
              by: item.ownerTeam,
              target: victim.kind,
              kind: item.kind,
              x: item.x,
              y: item.y,
              power: heavy ? 1.0 : 0.72,
              pts: bonkPts,
              combo: w.combo
            });

            if (victim.hp <= 0) {
              handleKO(w, victim, false, evs);
            }

            // Spring-nut ricochets once; other projectiles scatter loose!
            if (item.kind === 'nut' && item.bounces < 2) {
              item.vx = -item.vx * 0.7 + (nextRng(w) - 0.5) * 200;
              item.vy = -item.vy * 0.7 + (nextRng(w) - 0.5) * 200;
              item.bounces++;
            } else {
              item.state = 'loose';
              item.ownerId = -1;
              item.ownerTeam = -1;
              item.vx = -ix * 180 + (nextRng(w) - 0.5) * 140;
              item.vy = -iy * 180 + (nextRng(w) - 0.5) * 140;
            }
            hitBot = true;
            break;
          }
        }
        if (hitBot) continue;
      }

      // Remove loose items that somehow drift into a pit so arena stays crisp
      if (item.state === 'loose') {
        for (var pk = 0; pk < PITS.length; pk++) {
          if (distSq(item.x, item.y, PITS[pk].x, PITS[pk].y) < (PITS[pk].r * 0.7) * (PITS[pk].r * 0.7)) {
            w.items.splice(idx, 1);
            break;
          }
        }
      }
    }
  }

  function finishMatch(w, evs) {
    if (w.over) return;
    w.over = true;
    var won = false;
    if (w.duo) {
      if (w.duoKos[0] > w.duoKos[1]) w.winner = 0;
      else if (w.duoKos[1] > w.duoKos[0]) w.winner = 1;
      else if (w.score > w.p2Score) w.winner = 0;
      else if (w.p2Score > w.score) w.winner = 1;
      else w.winner = 2; // Tie!
      won = w.winner === 0;
    } else {
      // Win solo Arena Cup by hitting score goal (gently scaled by DDA) or defeating the Boss!
      var winTarget = Math.round(lerp(360, 720, w.dda));
      won = w.bossDefeated || w.score >= winTarget || w.kos >= Math.round(lerp(3, 6, w.dda));
      w.winner = won ? 0 : 1;
    }

    var coins = w.duo
      ? 20
      : (18 + Math.min(85, Math.floor(w.score / 28)) + w.kos * 4 + (won ? 20 : 6));

    w.result = {
      duo: w.duo,
      won: won,
      winner: w.winner,
      score: w.score,
      p2Score: w.p2Score,
      kos: w.kos,
      duoKos: [w.duoKos[0], w.duoKos[1]],
      wave: w.wave,
      bestCombo: w.bestCombo,
      bossDefeated: w.bossDefeated,
      coins: coins
    };
    evs.push({ type: 'matchEnd', result: w.result });
  }

  function step(w, dt, input) {
    dt = clamp(dt || 0, 0, 0.05);
    input = input || {};
    var evs = [];
    if (w.over) return evs;

    w.animTime += dt;
    if (!w.demo) w.time += dt;

    // Decay visual timers
    for (var i = 0; i < 4; i++) {
      w.bumperLit[i] = Math.max(0, w.bumperLit[i] - dt * 3.2);
      w.wallFlash[i] = Math.max(0, w.wallFlash[i] - dt * 3.6);
    }
    w.waveBannerT = Math.max(0, w.waveBannerT - dt);
    if (w.comboT > 0) {
      w.comboT -= dt;
      if (w.comboT <= 0) w.combo = 0;
    }

    // Active play countdown
    if (!w.demo) {
      w.timeLeft = Math.max(0, w.timeLeft - dt);
      if (w.timeLeft <= 0) {
        finishMatch(w, evs);
        return evs;
      }
    }

    // Track real human player actions ONLY in non-demo play!
    if (!w.demo) {
      var p1Moved = Math.abs(input.p1x || 0) > 0.05 || Math.abs(input.p1y || 0) > 0.05;
      var p1Act = p1Moved || !!input.p1Attract || !!input.p1Release;
      var p2Moved = w.duo && (Math.abs(input.p2x || 0) > 0.05 || Math.abs(input.p2y || 0) > 0.05);
      var p2Act = w.duo && (p2Moved || !!input.p2Attract || !!input.p2Release);
      if (p1Act || p2Act) w.actions++;
    }

    // Spawn steady stream of bolts, golden gears, spring-nuts, anvils & batteries
    w.itemSpawnT -= dt;
    if (w.itemSpawnT <= 0) {
      w.itemSpawnT = w.items.length < 10 ? 0.85 : 1.75;
      if (w.items.length < 18) {
        var roll = nextRng(w);
        var kind = roll < 0.48 ? 'bolt' : (roll < 0.78 ? 'gear' : 'nut');
        spawnItem(w, kind, null, null, null);
      }
    }

    w.specialSpawnT -= dt;
    if (w.specialSpawnT <= 0) {
      w.specialSpawnT = w.duo ? 6.5 : 9.0;
      if (w.duo || w.wave >= 3 || w.demo) {
        var spKind = nextRng(w) < 0.52 ? 'anvil' : 'battery';
        spawnItem(w, spKind, null, null, w.demo ? null : evs);
      } else {
        // Early solo waves still drop a joyful Overcharge Battery!
        spawnItem(w, 'battery', null, null, w.demo ? null : evs);
      }
    }

    // Step every bot (snapshot array length in case of KO removal)
    for (var bi = w.bots.length - 1; bi >= 0; bi--) {
      var bot = w.bots[bi];
      if (!bot) continue;
      var ctrl;
      if (!w.demo && bot.kind === 'p1') {
        ctrl = { mx: input.p1x || 0, my: input.p1y || 0, attract: !!input.p1Attract, release: !!input.p1Release };
      } else if (!w.demo && w.duo && bot.kind === 'p2') {
        ctrl = { mx: input.p2x || 0, my: input.p2y || 0, attract: !!input.p2Attract, release: !!input.p2Release };
      } else {
        ctrl = decideBotAI(w, bot, dt);
      }
      stepBot(w, bot, ctrl, dt, evs);
      if (w.over) return evs;
    }

    collideBots(w, evs);
    stepItems(w, dt, evs);
    if (w.over) return evs;
    updateWaves(w, evs);

    return evs;
  }

  function defaultSave() {
    return {
      v: SAVE_VERSION,
      coins: 0,
      owned: [0],
      skin: 0,
      bestScore: 0,
      wins: 0,
      matches: 0,
      duoWins: [0, 0]
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return d;
    d.coins = Math.max(0, raw.coins | 0);
    d.bestScore = Math.max(0, raw.bestScore | 0);
    d.wins = Math.max(0, raw.wins | 0);
    d.matches = Math.max(0, raw.matches | 0);
    if (Array.isArray(raw.owned)) {
      var seen = { 0: true };
      var out = [0];
      for (var i = 0; i < raw.owned.length; i++) {
        var id = raw.owned[i] | 0;
        if (id >= 0 && id < SHOP_ITEMS.length && !seen[id]) { seen[id] = true; out.push(id); }
      }
      d.owned = out;
    }
    var sk = raw.skin | 0;
    d.skin = d.owned.indexOf(sk) !== -1 ? sk : 0;
    if (Array.isArray(raw.duoWins) && raw.duoWins.length === 2) {
      d.duoWins = [Math.max(0, raw.duoWins[0] | 0), Math.max(0, raw.duoWins[1] | 0)];
    }
    return d;
  }

  function buyItem(save, idx) {
    if (idx < 0 || idx >= SHOP_ITEMS.length) return 'invalid';
    if (save.owned.indexOf(idx) !== -1) {
      save.skin = idx;
      return 'equip';
    }
    var cost = SHOP_ITEMS[idx].cost;
    if (save.coins < cost) return 'poor';
    save.coins -= cost;
    save.owned.push(idx);
    save.skin = idx;
    return 'buy';
  }

  function applyResult(save, res) {
    save.matches++;
    if (res.duo) {
      save.coins += res.coins;
      if (res.winner === 0 || res.winner === 1) save.duoWins[res.winner]++;
    } else {
      save.coins += res.coins;
      if (res.won) save.wins++;
      if (res.score > save.bestScore) save.bestScore = res.score;
    }
    return save;
  }

  function publicState(w, screen) {
    var p1 = null;
    for (var i = 0; i < w.bots.length; i++) {
      if (w.bots[i].kind === 'p1') { p1 = w.bots[i]; break; }
    }
    return {
      screen: screen,
      phase: w.over ? 'over' : (screen === 'play' || screen === 'pause' ? 'play' : screen),
      paused: screen === 'pause',
      mode: w.duo ? 'duo' : 'solo',
      time: +w.time.toFixed(3),
      timeLeft: +w.timeLeft.toFixed(2),
      score: w.score,
      p2Score: w.p2Score,
      actions: w.actions,
      wave: w.wave,
      kos: w.kos,
      duoKos: [w.duoKos[0], w.duoKos[1]],
      combo: w.combo,
      orbitCount: p1 ? p1.orbitCount : 0,
      overcharged: p1 ? p1.overchargeT > 0 : false,
      bossActive: w.bossActive,
      winner: w.winner,
      bots: w.bots.map(function (b) {
        return {
          id: b.id,
          kind: b.kind,
          x: Math.round(b.x),
          y: Math.round(b.y),
          hp: b.hp,
          orbit: b.orbitCount,
          attracting: b.attracting,
          respawn: b.respawnT > 0
        };
      }),
      items: w.items.length
    };
  }

  return {
    W: W,
    H: H,
    ARENA: ARENA,
    PITS: PITS,
    BUMPERS: BUMPERS,
    MATCH_TIME: MATCH_TIME,
    DUO_WIN_KOS: DUO_WIN_KOS,
    SAVE_VERSION: SAVE_VERSION,
    SHOP_ITEMS: SHOP_ITEMS,
    WAVE_LABELS: WAVE_LABELS,
    create: create,
    step: step,
    spawnItem: spawnItem,
    triggerRepel: triggerRepel,
    loadSave: loadSave,
    buyItem: buyItem,
    applyResult: applyResult,
    publicState: publicState
  };
});

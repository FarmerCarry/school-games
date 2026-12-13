/* Magnet Mayhem (فوضى المغناطيس) — Pure deterministic 1-Click Magnetic Bumper Sumo engine.
 * Zero DOM, zero Kit, zero Math.random, zero storage/network. Runs in browser & Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MM = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var ARENA = { x: 108, y: 96, w: 1064, h: 544, r: 68 };
  var DUO_TIME = 35;
  var DUO_WIN_KOS = 5;
  var MAX_ITEMS = 22;
  var SAVE_VERSION = 2;

  // 4 corner knockout vortex gates (active in Wave 3+ and 2P; Waves 1-2 shield player with safe outer bumpers!)
  var PITS = [
    { x: ARENA.x + 56, y: ARENA.y + 56, r: 50 },
    { x: ARENA.x + ARENA.w - 56, y: ARENA.y + 56, r: 50 },
    { x: ARENA.x + 56, y: ARENA.y + ARENA.h - 56, r: 50 },
    { x: ARENA.x + ARENA.w - 56, y: ARENA.y + ARENA.h - 56, r: 50 }
  ];

  // 4 Tesla shock-bumpers for bouncy pinball sumo chains
  var BUMPERS = [
    { x: 396, y: 248, r: 28 },
    { x: 884, y: 248, r: 28 },
    { x: 396, y: 488, r: 28 },
    { x: 884, y: 488, r: 28 }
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

  var WAVE_SPECS = [
    { wave: 1, time: 30, goal: 3, rivals: 2, safePlayer: true, boss: false, label: 'الموجة 1: حلبة الصدمات الآمنة!' },
    { wave: 2, time: 30, goal: 4, rivals: 3, safePlayer: true, boss: false, label: 'الموجة 2: روبوتات التيربو!' },
    { wave: 3, time: 35, goal: 1, rivals: 2, safePlayer: false, boss: true, label: 'الموجة 3: العملاق المغناطيسي!' },
    { wave: 4, time: 30, goal: 5, rivals: 3, safePlayer: false, boss: false, label: 'الموجة 4: بطولة الصدمات!' },
    { wave: 5, time: 35, goal: 1, rivals: 3, safePlayer: false, boss: true, label: 'الموجة 5: العملاق الخارق!' }
  ];

  function waveSpec(n) {
    var idx = Math.max(1, n | 0);
    if (idx <= WAVE_SPECS.length) return WAVE_SPECS[idx - 1];
    var isBoss = idx % 3 === 0;
    return {
      wave: idx,
      time: isBoss ? 35 : 30,
      goal: isBoss ? 1 : Math.min(7, 4 + Math.floor(idx / 2)),
      rivals: isBoss ? 3 : 4,
      safePlayer: false,
      boss: isBoss,
      label: isBoss ? ('الموجة ' + idx + ': العملاق المغناطيسي!') : ('الموجة ' + idx + ': تحدّي السومو!')
    };
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function distSq(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; }

  function nextRng(w) {
    w.rng = (w.rng + 0x6D2B79F5) >>> 0;
    var t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function makeBot(id, kind, team, x, y, skin, dda, waveNum) {
    var isBoss = kind === 'boss';
    var isPlayer = kind === 'p1' || kind === 'p2';
    var wBoost = Math.min(0.28, Math.max(0, (waveNum - 1) * 0.05));
    var maxHp = isBoss ? Math.round(lerp(6, 9, dda)) : (isPlayer ? 4 : (kind === 'rival' ? Math.round(lerp(2, 3, dda)) : 2));
    var mass = isBoss ? lerp(1.75, 2.2, dda) : (isPlayer ? 1.05 : lerp(0.76, 1.12, dda));
    return {
      id: id,
      kind: kind,
      team: team,
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      r: isBoss ? 52 : (isPlayer ? 34 : 29),
      angle: team === 1 ? Math.PI : 0,
      skin: skin || 0,
      mass: mass,
      pulseT: 0,
      pulseCD: 0,
      pulseCharge: 0,
      overchargeT: 0,
      stunT: 0,
      invulnT: isPlayer ? 0.8 : 0.45,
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
      aiTimer: 0.3,
      aiPulseCD: lerp(2.2, 1.05, dda),
      aiDirX: 0,
      aiDirY: 0,
      speedMul: isBoss ? lerp(0.68, 0.86, dda) : (isPlayer ? 1.0 : lerp(0.72, 1.04, dda) + wBoost * 0.35),
      colorIdx: id % 4
    };
  }

  function findSafeSpawn(w, preferCenter) {
    for (var tries = 0; tries < 14; tries++) {
      var x = preferCenter
        ? (W * 0.5 + (nextRng(w) - 0.5) * 320)
        : (ARENA.x + 145 + nextRng(w) * (ARENA.w - 290));
      var y = preferCenter
        ? (ARENA.y + ARENA.h * 0.5 + (nextRng(w) - 0.5) * 190)
        : (ARENA.y + 120 + nextRng(w) * (ARENA.h - 240));
      var ok = true;
      for (var i = 0; i < PITS.length; i++) {
        if (distSq(x, y, PITS[i].x, PITS[i].y) < 120 * 120) { ok = false; break; }
      }
      if (ok) {
        for (var j = 0; j < BUMPERS.length; j++) {
          if (distSq(x, y, BUMPERS[j].x, BUMPERS[j].y) < 82 * 82) { ok = false; break; }
        }
      }
      if (ok) return { x: x, y: y };
    }
    return { x: W * 0.5, y: ARENA.y + ARENA.h * 0.5 };
  }

  function spawnItem(w, kind, x, y, evs) {
    if (w.items.length >= MAX_ITEMS) {
      for (var i = 0; i < w.items.length; i++) {
        if (w.items[i].state === 'loose' && (w.items[i].kind === 'bolt' || w.items[i].kind === 'coin')) {
          w.items.splice(i, 1);
          break;
        }
      }
      if (w.items.length >= MAX_ITEMS) return null;
    }
    var pos = (x != null && y != null) ? { x: x, y: y } : findSafeSpawn(w, kind === 'anvil' || kind === 'battery');
    var r = kind === 'anvil' ? 22 : (kind === 'battery' ? 19 : (kind === 'gear' ? 17 : 15));
    var item = {
      id: ++w.nextItemId,
      kind: kind,
      x: pos.x,
      y: pos.y,
      vx: (nextRng(w) - 0.5) * 36,
      vy: (nextRng(w) - 0.5) * 36,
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
    var p1 = w.bots[0];
    if (p1 && distSq(pos.x, pos.y, p1.x, p1.y) < 230 * 230) {
      pos.x = p1.x < W * 0.5 ? ARENA.x + ARENA.w - 220 : ARENA.x + 220;
      pos.y = p1.y < H * 0.5 ? ARENA.y + ARENA.h - 170 : ARENA.y + 170;
    }
    var bot = makeBot(++w.nextBotId, isBoss ? 'boss' : 'rival', 2, pos.x, pos.y, 0, w.dda, w.wave);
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
    var dda = clamp(opts.dda != null ? opts.dda : 0.25, 0, 1);
    var duo = !!opts.duo;
    var wave = duo ? 1 : Math.max(1, (opts.wave | 0) || 1);
    var spec = waveSpec(wave);
    var skin = clamp(opts.skin | 0, 0, SHOP_ITEMS.length - 1);
    var p2Skin = opts.p2Skin != null ? clamp(opts.p2Skin | 0, 0, SHOP_ITEMS.length - 1) : ((skin + 2) % SHOP_ITEMS.length);
    var matchTime = opts.matchTime || (duo ? DUO_TIME : spec.time);

    var w = {
      seed: seed,
      rng: seed || 1,
      duo: duo,
      waitingStart: opts.waitStart !== false,
      dda: dda,
      skin: skin,
      p2Skin: p2Skin,
      time: 0,
      animTime: 0,
      timeLeft: matchTime,
      matchTime: matchTime,
      score: 0,
      p2Score: 0,
      coinsEarned: 0,
      actions: 0,
      pulses: 0,
      wave: wave,
      waveGoal: duo ? (opts.winKos || DUO_WIN_KOS) : spec.goal,
      safeBumpers: !duo && spec.safePlayer, // Waves 1-2: player NEVER self-KOs!
      pitsOpen: duo || !spec.safePlayer,
      kos: 0,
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
      ringOuts: [], // short flying-out visual trails for rivals flung over the edge
      bumperLit: [0, 0, 0, 0],
      wallFlash: [0, 0, 0, 0],
      itemSpawnT: 1.0,
      specialSpawnT: duo ? 5.5 : 7.5,
      waveBannerT: 2.0
    };

    if (duo) {
      w.bots.push(makeBot(++w.nextBotId, 'p1', 0, 340, ARENA.y + ARENA.h * 0.5, skin, dda, 1));
      w.bots.push(makeBot(++w.nextBotId, 'p2', 1, W - 340, ARENA.y + ARENA.h * 0.5, p2Skin, dda, 1));
      // 2 bouncy mini-bots for chaotic bumper combos
      w.bots.push(makeBot(++w.nextBotId, 'rival', 2, W * 0.5, ARENA.y + 135, 0, 0.35, 1));
      w.bots.push(makeBot(++w.nextBotId, 'rival', 2, W * 0.5, ARENA.y + ARENA.h - 135, 0, 0.35, 1));
    } else {
      w.bots.push(makeBot(++w.nextBotId, 'p1', 0, W * 0.5 - 160, ARENA.y + ARENA.h * 0.5, skin, dda, wave));
      if (spec.boss) {
        spawnRival(w, true, null);
      }
      var count = spec.rivals;
      for (var r = 0; r < count; r++) {
        spawnRival(w, false, null);
      }
    }

    // Seed glowing magnetic coins, golden gears, and steel bolts
    var startKinds = ['coin', 'gear', 'bolt', 'coin', 'bolt', 'gear', 'coin', 'bolt'];
    for (var i = 0; i < startKinds.length; i++) {
      spawnItem(w, startKinds[i], null, null, null);
    }
    if (duo || wave >= 2) {
      spawnItem(w, wave >= 2 ? 'battery' : 'anvil', W * 0.5, ARENA.y + ARENA.h * 0.5, null);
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
      if (o.id === bot.id || o.respawnT > 0 || o.team === bot.team) continue;
      var d = distSq(bot.x, bot.y, o.x, o.y);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  function awardPoints(w, team, pts, countCombo) {
    if (countCombo) {
      w.combo++;
      w.comboT = 4.5;
      if (w.combo > w.bestCombo) w.bestCombo = w.combo;
    }
    var mult = team === 0 ? Math.min(4, 1 + Math.floor(w.combo / 2) * 0.5) : 1;
    var total = Math.round(pts * mult);
    if (team === 0) w.score += total;
    else if (team === 1) w.p2Score += total;
    return total;
  }

  // Instant 1-Click Magnetic Shockwave Pulse!
  // Flings rival bots & magnetic coins/bolts outward in a super-satisfying sumo blast.
  function triggerPulse(w, bot, evs) {
    if (bot.pulseCD > 0 || bot.respawnT > 0) return false;
    var over = bot.overchargeT > 0;
    var isPlayer = bot.kind === 'p1' || bot.kind === 'p2';
    var powerMul = (over ? 1.38 : 1.0) * (isPlayer && !w.duo ? lerp(1.16, 0.94, w.dda) : 1.0);
    bot.pulseT = 0.36;
    bot.pulseCD = over ? 0.28 : 0.40;
    bot.squashX = 1.30;
    bot.squashY = 0.74;
    bot.expr = 'cheer';
    bot.exprT = 0.32;
    if (isPlayer) w.pulses++;

    // Launch all auto-magnetized orbiting bolts/anvils toward nearest rival!
    var target = nearestEnemy(w, bot);
    var launched = 0;
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.state !== 'orbit' || it.ownerId !== bot.id) continue;
      launched++;
      var dx = it.x - bot.x, dy = it.y - bot.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / d, uy = dy / d;

      if (target) {
        var tx = target.x - bot.x, ty = target.y - bot.y;
        var td = Math.sqrt(tx * tx + ty * ty) || 1;
        var aimW = isPlayer ? lerp(0.80, 0.62, w.dda) : 0.52;
        var fan = ((launched - 1) - (bot.orbitCount - 1) * 0.5) * 0.16;
        var tAng = Math.atan2(ty / td, tx / td) + fan;
        var bx = ux * (1 - aimW) + Math.cos(tAng) * aimW;
        var by = uy * (1 - aimW) + Math.sin(tAng) * aimW;
        var bl = Math.sqrt(bx * bx + by * by) || 1;
        ux = bx / bl;
        uy = by / bl;
      }

      var spd = (it.kind === 'anvil' ? 780 : 900) * powerMul;
      it.state = 'shot';
      it.ownerTeam = bot.team;
      it.vx = ux * spd;
      it.vy = uy * spd;
      it.vrot = (launched % 2 === 0 ? 1 : -1) * 18;
      it.shotLife = 1.65;
      it.bounces = 0;
      it.x = bot.x + ux * (bot.r + it.r + 6);
      it.y = bot.y + uy * (bot.r + it.r + 6);
    }
    bot.orbitCount = 0;

    // Wide chunky Magnetic Shockwave flings nearby enemies AND scatters loose magnetic coins!
    var waveR = (over ? 265 : 225) + bot.r;
    var hitCount = 0;
    for (var j = 0; j < w.bots.length; j++) {
      var o = w.bots[j];
      if (o.id === bot.id || o.team === bot.team || o.respawnT > 0 || o.invulnT > 0) continue;
      var ox = o.x - bot.x, oy = o.y - bot.y;
      var od = Math.sqrt(ox * ox + oy * oy) || 0.001;
      if (od < waveR + o.r) {
        hitCount++;
        var falloff = clamp(1 - (od / (waveR + o.r)) * 0.45, 0.45, 1);
        var kbBase = o.kind === 'boss' ? 470 : (isPlayer ? 760 : 480);
        var push = (kbBase * powerMul * falloff) / o.mass;
        o.vx += (ox / od) * push;
        o.vy += (oy / od) * push;
        o.stunT = Math.max(o.stunT, o.kind === 'boss' ? 0.36 : 0.72);
        o.squashX = 0.76;
        o.squashY = 1.28;
        o.expr = 'zap';
        o.exprT = 0.45;
        if (bot.team === 0 || bot.team === 1) {
          o.lastHitBy = bot.team;
          o.lastHitT = 3.8;
          if (o.kind === 'boss') o.hp = Math.max(1, o.hp - 1);
        }
        var bPts = (bot.team === 0 || bot.team === 1) ? awardPoints(w, bot.team, 30, true) : 0;
        evs.push({ type: 'bonk', by: bot.team, target: o.kind, x: o.x, y: o.y, power: clamp(falloff, 0.5, 1), wave: true, pts: bPts, combo: w.combo });
      }
    }

    // Fling nearby loose coins & bolts outward in a sparkling magnetic burst!
    for (var k = 0; k < w.items.length; k++) {
      var loose = w.items[k];
      if (loose.state !== 'loose') continue;
      var lx = loose.x - bot.x, ly = loose.y - bot.y;
      var ld = Math.sqrt(lx * lx + ly * ly) || 0.001;
      if (ld < waveR) {
        var lf = clamp(1 - ld / waveR, 0.25, 1) * 420;
        loose.vx += (lx / ld) * lf;
        loose.vy += (ly / ld) * lf;
      }
    }

    evs.push({ type: 'pulse', by: bot.team, x: bot.x, y: bot.y, count: launched, hits: hitCount, power: clamp(powerMul * 0.75, 0.45, 1), over: over });
    return true;
  }

  function handleKO(w, bot, ringOut, evs) {
    if (bot.respawnT > 0) return;
    var killer = (bot.lastHitT > 0 && (bot.lastHitBy === 0 || bot.lastHitBy === 1)) ? bot.lastHitBy : -1;

    // Drop any orbiting items back into the ring
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.ownerId === bot.id && it.state === 'orbit') {
        it.state = 'loose';
        it.ownerId = -1;
        it.ownerTeam = -1;
        it.vx = (nextRng(w) - 0.5) * 240;
        it.vy = (nextRng(w) - 0.5) * 240;
      }
    }
    bot.orbitCount = 0;

    var kx = bot.x, ky = bot.y;
    // Record brief comical fly-out ring-out ghost for renderer
    if (ringOut) {
      w.ringOuts.push({ x: kx, y: ky, vx: clamp(bot.vx, -650, 650), vy: clamp(bot.vy, -650, 650), kind: bot.kind, colorIdx: bot.colorIdx, t: 0.45, max: 0.45 });
      if (w.ringOuts.length > 8) w.ringOuts.shift();
    }

    if (w.duo) {
      if (bot.kind === 'p1' || bot.kind === 'p2') {
        var scorer = bot.kind === 'p1' ? 1 : 0;
        w.duoKos[scorer]++;
        awardPoints(w, scorer, ringOut ? 200 : 140, false);
        bot.respawnT = 0.95;
        bot.vx = 0; bot.vy = 0;
        evs.push({ type: 'ko', by: scorer, victim: bot.kind, x: kx, y: ky, ringOut: !!ringOut, pts: ringOut ? 200 : 140 });
        if (w.duoKos[scorer] >= w.winKos) finishMatch(w, evs);
      } else {
        var dPts = killer !== -1 ? awardPoints(w, killer, 80, false) : 0;
        bot.respawnT = 2.2;
        bot.vx = 0; bot.vy = 0;
        evs.push({ type: 'ko', by: killer, victim: 'rival', x: kx, y: ky, ringOut: !!ringOut, pts: dPts });
      }
      return;
    }

    // Solo player KO (only possible Wave 3+ when corner gates are open!)
    if (bot.kind === 'p1') {
      w.combo = 0;
      w.comboT = 0;
      bot.respawnT = 0.85;
      bot.vx = 0; bot.vy = 0;
      evs.push({ type: 'playerKO', x: kx, y: ky, ringOut: !!ringOut });
      return;
    }

    // Rival or Boss Ring-Out KO!
    var isBoss = bot.kind === 'boss';
    var basePts = isBoss ? 500 : (ringOut ? 180 : 140);
    var earned = awardPoints(w, 0, basePts, true);
    w.kos++;
    w.coinsEarned += isBoss ? 30 : 8;
    if (isBoss) {
      w.bossActive = false;
      w.bossDefeated = true;
    }
    evs.push({ type: 'ko', by: 0, victim: bot.kind, boss: isBoss, x: kx, y: ky, ringOut: !!ringOut, pts: earned, combo: w.combo });

    for (var bi = 0; bi < w.bots.length; bi++) {
      if (w.bots[bi].id === bot.id) {
        w.bots.splice(bi, 1);
        break;
      }
    }

    // Spawn celebratory magnetic coin(s) inside the ring
    var cx = clamp(kx, ARENA.x + 120, ARENA.x + ARENA.w - 120);
    var cy = clamp(ky, ARENA.y + 120, ARENA.y + ARENA.h - 120);
    spawnItem(w, 'coin', cx, cy, null);
    spawnItem(w, 'gear', clamp(cx + 35, ARENA.x + 120, ARENA.x + ARENA.w - 120), cy, null);

    // Check immediate wave victory!
    var spec = waveSpec(w.wave);
    if ((spec.boss && w.bossDefeated) || (!spec.boss && w.kos >= w.waveGoal)) {
      var timeBonus = Math.round(w.timeLeft * 12);
      if (timeBonus > 0) awardPoints(w, 0, timeBonus, false);
      finishMatch(w, evs);
    }
  }

  function decideBotAI(w, bot, dt) {
    bot.aiTimer -= dt;
    bot.aiPulseCD = Math.max(0, bot.aiPulseCD - dt);
    var target = nearestEnemy(w, bot);
    var res = { mx: bot.aiDirX, my: bot.aiDirY, pulse: false };

    if (bot.aiTimer <= 0) {
      var skill = w.dda;
      bot.aiTimer = lerp(0.46, 0.18, skill) * (0.75 + nextRng(w) * 0.5);

      // Avoid arena outer edges / corner gates when healthy
      var avoidX = 0, avoidY = 0;
      if (bot.x < ARENA.x + 110) avoidX += 1.2;
      if (bot.x > ARENA.x + ARENA.w - 110) avoidX -= 1.2;
      if (bot.y < ARENA.y + 100) avoidY += 1.2;
      if (bot.y > ARENA.y + ARENA.h - 100) avoidY -= 1.2;

      if (avoidX !== 0 || avoidY !== 0) {
        bot.aiDirX = avoidX;
        bot.aiDirY = avoidY;
      } else if (target) {
        var spread = lerp(165, 55, skill);
        bot.aiDirX = target.x - bot.x + (nextRng(w) - 0.5) * spread;
        bot.aiDirY = target.y - bot.y + (nextRng(w) - 0.5) * spread;
        var td = distSq(bot.x, bot.y, target.x, target.y);
        // Only pulse occasionally (and gently at low DDA so kids dominate!)
        if (td < 185 * 185 && bot.aiPulseCD <= 0 && nextRng(w) < lerp(0.18, 0.65, skill)) {
          res.pulse = true;
          bot.aiPulseCD = lerp(2.8, 1.15, skill);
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
          ? { x: w.duo ? 340 : W * 0.5, y: ARENA.y + ARENA.h * 0.5 }
          : (bot.kind === 'p2' ? { x: W - 340, y: ARENA.y + ARENA.h * 0.5 } : findSafeSpawn(w, false));
        bot.x = sp.x;
        bot.y = sp.y;
        bot.vx = 0;
        bot.vy = 0;
        bot.hp = bot.maxHp;
        bot.stunT = 0;
        bot.invulnT = 1.25;
        bot.lastHitBy = -1;
        bot.lastHitT = 0;
        bot.squashX = 1.26;
        bot.squashY = 0.76;
        evs.push({ type: 'respawn', kind: bot.kind, x: bot.x, y: bot.y });
      }
      return;
    }

    bot.pulseT = Math.max(0, bot.pulseT - dt);
    bot.pulseCD = Math.max(0, bot.pulseCD - dt);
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
    bot.orbitPhase += dt * (bot.overchargeT > 0 ? 6.8 : 4.8);

    // 1-Click Magnetic Shockwave Pulse!
    if (ctrl.pulse && bot.stunT <= 0.15) {
      triggerPulse(w, bot, evs);
    }

    var mx = ctrl.mx || 0, my = ctrl.my || 0;
    var ml = Math.sqrt(mx * mx + my * my);
    if (ml > 1) { mx /= ml; my /= ml; }

    var overMul = bot.overchargeT > 0 ? 1.24 : 1.0;
    var isPlayer = bot.kind === 'p1' || bot.kind === 'p2';
    var baseAccel = (isPlayer ? 2150 : 1220) * bot.speedMul * overMul;
    var controlFactor = bot.stunT > 0 ? 0.20 : 1.0;

    bot.vx += mx * baseAccel * controlFactor * dt;
    bot.vy += my * baseAccel * controlFactor * dt;

    // Low drag while stunned so blasted bots glide satisfyingly over the sumo ring edge!
    var drag = bot.stunT > 0 ? 0.974 : 0.885;
    var dragPow = Math.pow(drag, dt * 60);
    bot.vx *= dragPow;
    bot.vy *= dragPow;

    // Gentle safety curb around open corner gates when NOT stunned (forgiving for young kids!)
    if (w.pitsOpen && bot.stunT <= 0.05 && isPlayer) {
      for (var pi = 0; pi < PITS.length; pi++) {
        var pit = PITS[pi];
        var pdx = bot.x - pit.x, pdy = bot.y - pit.y;
        var pd = Math.sqrt(pdx * pdx + pdy * pdy) || 1;
        var safeR = pit.r + bot.r + 14;
        if (pd < safeR) {
          var pushCurb = (1 - pd / safeR) * 760 * dt;
          bot.vx += (pdx / pd) * pushCurb;
          bot.vy += (pdy / pd) * pushCurb;
        }
      }
    }

    var maxV = bot.stunT > 0 ? 1040 : (490 * bot.speedMul * overMul);
    var curV = Math.sqrt(bot.vx * bot.vx + bot.vy * bot.vy);
    if (curV > maxV) {
      bot.vx = (bot.vx / curV) * maxV;
      bot.vy = (bot.vy / curV) * maxV;
    }

    bot.x += bot.vx * dt;
    bot.y += bot.vy * dt;

    // Smooth facing angle
    if (ml > 0.12) {
      var wantAng = Math.atan2(my, mx);
      var diff = wantAng - bot.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.angle += diff * Math.min(1, dt * 15);
    } else if (curV > 60) {
      var vAng = Math.atan2(bot.vy, bot.vx);
      var vdiff = vAng - bot.angle;
      while (vdiff > Math.PI) vdiff -= Math.PI * 2;
      while (vdiff < -Math.PI) vdiff += Math.PI * 2;
      bot.angle += vdiff * Math.min(1, dt * 8);
    }

    // Ring Perimeter Physics:
    // - Player on Waves 1-2: ALWAYS bounced safely back in by glowing outer safety bumpers (zero self-KO!)
    // - Rivals (and Boss when low HP or slammed hard) blasted over the glowing sumo ring edge -> INSTANT RING-OUT KO!
    var minX = ARENA.x + bot.r, maxX = ARENA.x + ARENA.w - bot.r;
    var minY = ARENA.y + bot.r, maxY = ARENA.y + ARENA.h - bot.r;
    var hitLeft = bot.x < minX, hitRight = bot.x > maxX, hitTop = bot.y < minY, hitBottom = bot.y > maxY;

    if (hitLeft || hitRight || hitTop || hitBottom) {
      var isRival = bot.kind === 'rival' || bot.kind === 'boss';
      var outSpeed = (hitLeft ? -bot.vx : (hitRight ? bot.vx : 0)) + (hitTop ? -bot.vy : (hitBottom ? bot.vy : 0));
      var blastedOut = isRival && bot.invulnT <= 0 && bot.lastHitT > 0 && (bot.stunT > 0.02 || outSpeed > 260);
      var canRingOutBoss = bot.kind !== 'boss' || bot.hp <= 2 || outSpeed > 520;

      if (blastedOut && canRingOutBoss) {
        if (hitLeft) w.wallFlash[3] = 1;
        if (hitRight) w.wallFlash[1] = 1;
        if (hitTop) w.wallFlash[0] = 1;
        if (hitBottom) w.wallFlash[2] = 1;
        handleKO(w, bot, true, evs);
        return;
      }

      // Safe springy outer bumper bounce!
      var bounce = bot.stunT > 0 ? 0.90 : 0.78;
      var safeKick = (isPlayer && w.safeBumpers) ? 160 : (bot.stunT > 0 ? 90 : 40);
      if (hitLeft) {
        bot.x = minX;
        bot.vx = Math.abs(bot.vx) * bounce + safeKick;
        w.wallFlash[3] = 1;
        bot.squashX = 0.78; bot.squashY = 1.24;
        if (Math.abs(bot.vx) > 170) evs.push({ type: 'wall', x: ARENA.x, y: bot.y, safe: isPlayer && w.safeBumpers });
      } else if (hitRight) {
        bot.x = maxX;
        bot.vx = -Math.abs(bot.vx) * bounce - safeKick;
        w.wallFlash[1] = 1;
        bot.squashX = 0.78; bot.squashY = 1.24;
        if (Math.abs(bot.vx) > 170) evs.push({ type: 'wall', x: ARENA.x + ARENA.w, y: bot.y, safe: isPlayer && w.safeBumpers });
      }
      if (hitTop) {
        bot.y = minY;
        bot.vy = Math.abs(bot.vy) * bounce + safeKick;
        w.wallFlash[0] = 1;
        bot.squashX = 1.24; bot.squashY = 0.78;
        if (Math.abs(bot.vy) > 170) evs.push({ type: 'wall', x: bot.x, y: ARENA.y, safe: isPlayer && w.safeBumpers });
      } else if (hitBottom) {
        bot.y = maxY;
        bot.vy = -Math.abs(bot.vy) * bounce - safeKick;
        w.wallFlash[2] = 1;
        bot.squashX = 1.24; bot.squashY = 0.78;
        if (Math.abs(bot.vy) > 170) evs.push({ type: 'wall', x: bot.x, y: ARENA.y + ARENA.h, safe: isPlayer && w.safeBumpers });
      }

      // Boss slammed hard into outer bumper takes damage!
      if (bot.kind === 'boss' && bot.stunT > 0 && bot.invulnT <= 0 && bot.lastHitT > 0) {
        bot.hp--;
        bot.invulnT = 0.25;
        if (bot.hp <= 0) { handleKO(w, bot, true, evs); return; }
      }
    }

    // Center Tesla Shock-Bumpers!
    for (var bi = 0; bi < BUMPERS.length; bi++) {
      var bmp = BUMPERS[bi];
      var bdx = bot.x - bmp.x, bdy = bot.y - bmp.y;
      var bd = Math.sqrt(bdx * bdx + bdy * bdy) || 0.001;
      var minD = bot.r + bmp.r;
      if (bd < minD) {
        var nx = bdx / bd, ny = bdy / bd;
        bot.x = bmp.x + nx * (minD + 2);
        bot.y = bmp.y + ny * (minD + 2);
        var bSpeed = Math.max(bot.stunT > 0 ? 680 : 460, Math.sqrt(bot.vx * bot.vx + bot.vy * bot.vy) * 1.18);
        bot.vx = nx * bSpeed;
        bot.vy = ny * bSpeed;
        bot.squashX = 0.76;
        bot.squashY = 1.26;
        w.bumperLit[bi] = 1.0;

        if (bot.stunT > 0 && bot.invulnT <= 0 && bot.lastHitT > 0 && (bot.lastHitBy === 0 || bot.lastHitBy === 1)) {
          bot.hp--;
          bot.expr = 'zap';
          bot.exprT = 0.45;
          var bPts = awardPoints(w, bot.lastHitBy, 45, false);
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

    // Corner KO Vortex Gates (ONLY active in Wave 3+ and 2P — NEVER kills player on Waves 1-2!)
    if (bot.invulnT <= 0 && (w.pitsOpen || !isPlayer)) {
      var pitCanKO = w.pitsOpen || (!isPlayer && bot.stunT > 0);
      if (pitCanKO && !(isPlayer && w.safeBumpers)) {
        for (var ki = 0; ki < PITS.length; ki++) {
          var kp = PITS[ki];
          var kdx = bot.x - kp.x, kdy = bot.y - kp.y;
          var kd = Math.sqrt(kdx * kdx + kdy * kdy);
          var fallR = bot.stunT > 0 ? (kp.r + bot.r * 0.30) : (kp.r * 0.68);
          if (kd < fallR) {
            handleKO(w, bot, true, evs);
            return;
          }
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
            var imp = (-rel * 1.0 + 185);
            a.vx -= nx * imp * (b.mass / (a.mass + b.mass));
            a.vy -= ny * imp * (b.mass / (a.mass + b.mass));
            b.vx += nx * imp * (a.mass / (a.mass + b.mass));
            b.vy += ny * imp * (a.mass / (a.mass + b.mass));
            a.squashX = b.squashX = 0.82;
            a.squashY = b.squashY = 1.20;
            if (a.team === 0 || a.team === 1) { b.lastHitBy = a.team; b.lastHitT = 3.0; }
            if (b.team === 0 || b.team === 1) { a.lastHitBy = b.team; a.lastHitT = 3.0; }
            evs.push({ type: 'bump', x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });
          }
        }
      }
    }
  }

  function stepItems(w, dt, evs) {
    for (var bi = 0; bi < w.bots.length; bi++) w.bots[bi].orbitCount = 0;
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.state === 'orbit') {
        var own = botById(w, it.ownerId);
        if (!own || own.respawnT > 0) {
          it.state = 'loose'; it.ownerId = -1; it.ownerTeam = -1;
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
        var orbitR = owner.r + 24 + (item.orbitIdx % 2) * 7;
        var tx = owner.x + Math.cos(ang) * orbitR;
        var ty = owner.y + Math.sin(ang) * orbitR;
        item.x = lerp(item.x, tx, Math.min(1, dt * 18));
        item.y = lerp(item.y, ty, Math.min(1, dt * 18));
        item.vx = 0; item.vy = 0;

        // Orbiting bumper ring nudges nearby rivals!
        for (var k = 0; k < w.bots.length; k++) {
          var foe = w.bots[k];
          if (foe.team === owner.team || foe.respawnT > 0 || foe.invulnT > 0) continue;
          var fdx = foe.x - item.x, fdy = foe.y - item.y;
          var fd = Math.sqrt(fdx * fdx + fdy * fdy) || 0.001;
          if (fd < foe.r + item.r) {
            var push = (item.kind === 'anvil' ? 420 : 280) / foe.mass;
            foe.vx += (fdx / fd) * push;
            foe.vy += (fdy / fd) * push;
            foe.stunT = Math.max(foe.stunT, 0.28);
            if (owner.team === 0 || owner.team === 1) { foe.lastHitBy = owner.team; foe.lastHitT = 3.2; }
            evs.push({ type: 'bonk', by: owner.team, target: foe.kind, x: item.x, y: item.y, power: 0.45 });
          }
        }
        continue;
      }

      if (item.state === 'loose') {
        // Auto-Magnet Vacuum! Gliding near coins, gears, bolts, & batteries pulls them straight in!
        var grabbed = false;
        for (var ai = 0; ai < w.bots.length; ai++) {
          var b = w.bots[ai];
          if (b.respawnT > 0) continue;
          var isPlayer = b.kind === 'p1' || b.kind === 'p2';
          var isCoin = item.kind === 'coin';
          var isBatt = item.kind === 'battery';
          if (!isPlayer && (isCoin || isBatt)) continue;
          var maxOrbit = b.overchargeT > 0 ? 7 : 5;

          var adx = b.x - item.x, ady = b.y - item.y;
          var ad = Math.sqrt(adx * adx + ady * ady) || 0.001;
          var pullR = isPlayer ? (b.overchargeT > 0 ? 275 : 210) : 135;

          if ((isCoin || isBatt || b.orbitCount < maxOrbit) && ad < pullR) {
            var pull = (1 - ad / pullR) * 1200 + 460;
            item.vx += (adx / ad) * pull * dt;
            item.vy += (ady / ad) * pull * dt;
          }

          var snapR = b.r + item.r + (isPlayer ? 22 : 10);
          if (ad < snapR) {
            if (isCoin) {
              var cp = awardPoints(w, b.team, 35, false);
              w.coinsEarned += 3;
              evs.push({ type: 'coin', by: b.team, x: item.x, y: item.y, pts: cp });
              w.items.splice(idx, 1);
              grabbed = true;
              break;
            } else if (isBatt) {
              b.overchargeT = 7.5;
              b.squashX = 1.28; b.squashY = 0.76;
              b.expr = 'cheer'; b.exprT = 0.6;
              var bp = awardPoints(w, b.team, 60, false);
              evs.push({ type: 'overcharge', by: b.team, x: b.x, y: b.y, pts: bp });
              w.items.splice(idx, 1);
              grabbed = true;
              break;
            } else if (b.orbitCount < maxOrbit) {
              item.state = 'orbit';
              item.ownerId = b.id;
              item.ownerTeam = b.team;
              item.orbitIdx = b.orbitCount++;
              if (item.kind === 'gear' && isPlayer) {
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
          item.state = 'loose'; item.ownerId = -1; item.ownerTeam = -1;
        }
      }

      item.x += item.vx * dt;
      item.y += item.vy * dt;

      var rest = item.kind === 'gear' ? 0.96 : 0.84;
      if (item.x - item.r < ARENA.x) { item.x = ARENA.x + item.r; item.vx = Math.abs(item.vx) * rest; item.bounces++; }
      if (item.x + item.r > ARENA.x + ARENA.w) { item.x = ARENA.x + ARENA.w - item.r; item.vx = -Math.abs(item.vx) * rest; item.bounces++; }
      if (item.y - item.r < ARENA.y) { item.y = ARENA.y + item.r; item.vy = Math.abs(item.vy) * rest; item.bounces++; }
      if (item.y + item.r > ARENA.y + ARENA.h) { item.y = ARENA.y + ARENA.h - item.r; item.vy = -Math.abs(item.vy) * rest; item.bounces++; }

      for (var bm = 0; bm < BUMPERS.length; bm++) {
        var bmp = BUMPERS[bm];
        var bdx = item.x - bmp.x, bdy = item.y - bmp.y;
        var bd = Math.sqrt(bdx * bdx + bdy * bdy) || 0.001;
        if (bd < item.r + bmp.r) {
          var bnx = bdx / bd, bny = bdy / bd;
          item.x = bmp.x + bnx * (item.r + bmp.r + 1);
          item.y = bmp.y + bny * (item.r + bmp.r + 1);
          var cur = Math.max(360, Math.sqrt(item.vx * item.vx + item.vy * item.vy));
          item.vx = bnx * cur; item.vy = bny * cur;
          w.bumperLit[bm] = Math.max(w.bumperLit[bm], 0.7);
        }
      }

      if (item.state === 'shot') {
        for (var ti = 0; ti < w.bots.length; ti++) {
          var victim = w.bots[ti];
          if (victim.respawnT > 0 || victim.invulnT > 0 || victim.team === item.ownerTeam) continue;
          var vdx = victim.x - item.x, vdy = victim.y - item.y;
          var vd = Math.sqrt(vdx * vdx + vdy * vdy) || 0.001;
          if (vd < victim.r + item.r + 4) {
            var spMag = Math.sqrt(item.vx * item.vx + item.vy * item.vy) || 1;
            var ix = item.vx / spMag, iy = item.vy / spMag;
            var heavy = item.kind === 'anvil';
            var kb = (heavy ? 820 : 580) / victim.mass;
            victim.vx += ix * kb;
            victim.vy += iy * kb;
            victim.stunT = Math.max(victim.stunT, heavy ? 0.85 : (victim.kind === 'boss' ? 0.35 : 0.62));
            victim.squashX = 0.74; victim.squashY = 1.3;
            victim.expr = 'zap'; victim.exprT = 0.45;
            victim.hp -= heavy ? 2 : 1;

            if (item.ownerTeam === 0 || item.ownerTeam === 1) {
              victim.lastHitBy = item.ownerTeam;
              victim.lastHitT = 3.8;
            }

            var bonkBase = heavy ? 80 : (item.kind === 'gear' ? 45 : 30);
            var bonkPts = (item.ownerTeam === 0 || item.ownerTeam === 1) ? awardPoints(w, item.ownerTeam, bonkBase, true) : 0;
            evs.push({
              type: 'bonk', by: item.ownerTeam, target: victim.kind, kind: item.kind,
              x: item.x, y: item.y, power: heavy ? 1.0 : 0.78, pts: bonkPts, combo: w.combo
            });

            if (victim.hp <= 0) handleKO(w, victim, false, evs);

            item.state = 'loose'; item.ownerId = -1; item.ownerTeam = -1;
            item.vx = -ix * 180 + (nextRng(w) - 0.5) * 140;
            item.vy = -iy * 180 + (nextRng(w) - 0.5) * 140;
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
    var spec = waveSpec(w.wave);
    if (w.duo) {
      if (w.duoKos[0] > w.duoKos[1]) w.winner = 0;
      else if (w.duoKos[1] > w.duoKos[0]) w.winner = 1;
      else if (w.score > w.p2Score) w.winner = 0;
      else if (w.p2Score > w.score) w.winner = 1;
      else w.winner = 2;
      won = w.winner === 0;
    } else {
      var winScore = Math.round(lerp(240, 440, w.dda));
      won = spec.boss ? w.bossDefeated : (w.kos >= w.waveGoal || w.score >= winScore);
      w.winner = won ? 0 : 1;
    }

    var coins = w.duo
      ? 22
      : (15 + w.coinsEarned + Math.min(45, Math.floor(w.score / 32)) + (won ? 18 : 6));

    w.result = {
      duo: w.duo,
      won: won,
      winner: w.winner,
      score: w.score,
      p2Score: w.p2Score,
      kos: w.kos,
      waveGoal: w.waveGoal,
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
    for (var r = w.ringOuts.length - 1; r >= 0; r--) {
      var ro = w.ringOuts[r];
      ro.t -= dt;
      ro.x += ro.vx * dt;
      ro.y += ro.vy * dt;
      if (ro.t <= 0) w.ringOuts.splice(r, 1);
    }

    var p1Moved = Math.abs(input.p1x || 0) > 0.05 || Math.abs(input.p1y || 0) > 0.05;
    var p1Pulse = !!input.p1Pulse;
    var p2Moved = w.duo && (Math.abs(input.p2x || 0) > 0.05 || Math.abs(input.p2y || 0) > 0.05);
    var p2Pulse = w.duo && !!input.p2Pulse;
    var anyAct = p1Moved || p1Pulse || p2Moved || p2Pulse;

    // Live zero-title wait state: ring animates gently, clock & AI wait until child's first move/pulse!
    if (w.waitingStart) {
      if (!anyAct) return evs;
      w.waitingStart = false;
      evs.push({ type: 'roundStart' });
    }

    w.time += dt;
    if (anyAct) w.actions++;

    for (var i = 0; i < 4; i++) {
      w.bumperLit[i] = Math.max(0, w.bumperLit[i] - dt * 3.2);
      w.wallFlash[i] = Math.max(0, w.wallFlash[i] - dt * 3.6);
    }
    w.waveBannerT = Math.max(0, w.waveBannerT - dt);
    if (w.comboT > 0) {
      w.comboT -= dt;
      if (w.comboT <= 0) w.combo = 0;
    }

    w.timeLeft = Math.max(0, w.timeLeft - dt);
    if (w.timeLeft <= 0) {
      finishMatch(w, evs);
      return evs;
    }

    // Spawn steady stream of magnetic coins, golden gears, and steel bolts
    w.itemSpawnT -= dt;
    if (w.itemSpawnT <= 0) {
      w.itemSpawnT = w.items.length < 8 ? 0.9 : 1.8;
      if (w.items.length < 15) {
        var roll = nextRng(w);
        var kind = roll < 0.42 ? 'coin' : (roll < 0.72 ? 'bolt' : 'gear');
        spawnItem(w, kind, null, null, null);
      }
    }

    w.specialSpawnT -= dt;
    if (w.specialSpawnT <= 0) {
      w.specialSpawnT = w.duo ? 6.5 : 8.5;
      var spKind = (w.wave >= 2 || w.duo) && nextRng(w) < 0.45 ? 'anvil' : 'battery';
      spawnItem(w, spKind, null, null, evs);
    }

    for (var bi = w.bots.length - 1; bi >= 0; bi--) {
      var bot = w.bots[bi];
      if (!bot) continue;
      var ctrl;
      if (bot.kind === 'p1') {
        ctrl = { mx: input.p1x || 0, my: input.p1y || 0, pulse: p1Pulse };
      } else if (w.duo && bot.kind === 'p2') {
        ctrl = { mx: input.p2x || 0, my: input.p2y || 0, pulse: p2Pulse };
      } else {
        ctrl = decideBotAI(w, bot, dt);
      }
      stepBot(w, bot, ctrl, dt, evs);
      if (w.over) return evs;
    }

    collideBots(w, evs);
    stepItems(w, dt, evs);
    if (w.over) return evs;

    // Keep rivals populated during the wave
    if (!w.duo) {
      var spec = waveSpec(w.wave);
      var want = spec.boss ? spec.rivals : Math.min(spec.rivals, Math.max(1, w.waveGoal - w.kos));
      while (countRivals(w) < (spec.boss ? want + (w.bossActive ? 1 : 0) : want)) {
        spawnRival(w, false, evs);
      }
    }

    return evs;
  }

  function defaultSave() {
    return {
      v: SAVE_VERSION,
      coins: 0,
      owned: [0],
      skin: 0,
      bestScore: 0,
      bestWave: 1,
      wins: 0,
      matches: 0,
      duoWins: [0, 0]
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object') return d;
    if (raw.v !== SAVE_VERSION && raw.v !== 1) return d;
    d.coins = Math.max(0, raw.coins | 0);
    d.bestScore = Math.max(0, raw.bestScore | 0);
    d.bestWave = Math.max(1, (raw.bestWave | 0) || 1);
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
    save.coins += res.coins;
    if (res.duo) {
      if (res.winner === 0 || res.winner === 1) save.duoWins[res.winner]++;
    } else {
      if (res.won) {
        save.wins++;
        if (res.wave + 1 > save.bestWave) save.bestWave = res.wave + 1;
      }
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
      phase: w.over ? 'over' : (w.waitingStart ? 'ready' : (screen === 'play' || screen === 'pause' ? 'play' : screen)),
      paused: screen === 'pause',
      waitingStart: w.waitingStart,
      mode: w.duo ? 'duo' : 'solo',
      time: +w.time.toFixed(3),
      timeLeft: +w.timeLeft.toFixed(2),
      score: w.score,
      p2Score: w.p2Score,
      actions: w.actions,
      pulses: w.pulses,
      wave: w.wave,
      waveGoal: w.waveGoal,
      safeBumpers: w.safeBumpers,
      pitsOpen: w.pitsOpen,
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
    DUO_TIME: DUO_TIME,
    DUO_WIN_KOS: DUO_WIN_KOS,
    SAVE_VERSION: SAVE_VERSION,
    SHOP_ITEMS: SHOP_ITEMS,
    WAVE_SPECS: WAVE_SPECS,
    waveSpec: waveSpec,
    create: create,
    step: step,
    spawnItem: spawnItem,
    triggerPulse: triggerPulse,
    loadSave: loadSave,
    buyItem: buyItem,
    applyResult: applyResult,
    publicState: publicState
  };
});

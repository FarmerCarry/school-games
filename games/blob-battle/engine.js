/* Bumper Slime Dash (معركة الهلام) — pure deterministic simulation engine.
 * Pure Node-testable simulation with zero DOM or telemetry calls.
 * Exposes window.BB_ENGINE. */
(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var ARENA_SIZE = 1600;
  var MATCH_TIME = 60;
  var START_MASS = 40;
  var MIN_MASS = 30;
  var DASH_CD = 0.85;
  var DASH_DUR = 0.34;
  var INVULN_DUR = 2.0;
  var MAGNET_DUR = 3.6;

  var PCOLS = ['#ff5c8a', '#ffb31a', '#3ddc84', '#2fb5ff', '#8e5cff', '#ff7a3d', '#12c9b5', '#f368e0'];

  var ARENAS = [
    {
      id: 'arena1', name: 'ساحة الحلوى', diff: 'مرحة', icon: '🍬',
      size: ARENA_SIZE, bots: 7, pellets: 210, stars: 16, goal: 450,
      theme: { bg: '#f2fcf4', grid: '#d6f2dd', out: '#bce8c8', border: '#46c762', bumper: '#ff7eb6', bumperRim: '#d93d82' }
    },
    {
      id: 'arena2', name: 'ساحة المحيط', diff: 'سريعة', icon: '🌊',
      size: ARENA_SIZE, bots: 8, pellets: 220, stars: 18, goal: 540,
      theme: { bg: '#edf8ff', grid: '#cde7fa', out: '#a9d7f5', border: '#2998e8', bumper: '#ffd23f', bumperRim: '#d49400' }
    },
    {
      id: 'arena3', name: 'ساحة الحمم', diff: 'حماسية', icon: '🌋',
      size: ARENA_SIZE, bots: 9, pellets: 230, stars: 20, goal: 640,
      theme: { bg: '#fff4ec', grid: '#f8dcc8', out: '#f2be9d', border: '#ff6938', bumper: '#8e5cff', bumperRim: '#5a2fd4' }
    }
  ];

  var NAMES = [
    'بطبوط', 'فقاعة', 'زلابية', 'كعكوش', 'مشمش', 'بندق', 'فستق', 'سمسم',
    'لولو', 'ميمي', 'توتو', 'دبدوب', 'قرقور', 'نمنم', 'فرفور', 'زيزو',
    'بسبوسة', 'كركر', 'شمشوم', 'سكّر', 'حلاوة', 'كرملة', 'جيلي', 'عسولة'
  ];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function radius(m) {
    return 4.6 * Math.sqrt(Math.max(10, m)) + 6;
  }

  function baseSpeed(m) {
    return clamp(445 - Math.sqrt(Math.max(10, m)) * 7.2, 245, 395);
  }

  function makeRng(seed) {
    if (typeof seed === 'function') return seed;
    if (typeof seed === 'number' && isFinite(seed)) {
      var s = (seed >>> 0) || 1;
      return function () {
        s = (s + 0x6d2b79f5) | 0;
        var t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    return Math.random;
  }

  function randRange(rng, a, b) { return a + rng() * (b - a); }

  function makeBumpers(ws) {
    var d = ws * 0.26;
    return [
      { x: d, y: d, r: 44, hitT: 0 },
      { x: ws - d, y: d, r: 44, hitT: 0 },
      { x: d, y: ws - d, r: 44, hitT: 0 },
      { x: ws - d, y: ws - d, r: 44, hitT: 0 }
    ];
  }

  function create(opts) {
    opts = opts || {};
    var arenaIdx = clamp((opts.arenaIdx | 0), 0, ARENAS.length - 1);
    var ar = ARENAS[arenaIdx];
    var rng = makeRng(opts.rng);
    var dda = opts.dda || {};
    var cfg = {
      botMaxRatio: clamp(dda.botMaxRatio != null ? dda.botMaxRatio : 1.45, 1.05, 2.5),
      botAggro: clamp(dda.botAggro != null ? dda.botAggro : 0.32, 0.05, 0.9),
      botDashChance: clamp(dda.botDashChance != null ? dda.botDashChance : 0.14, 0, 0.6),
      botSpeedMul: clamp(dda.botSpeedMul != null ? dda.botSpeedMul : 0.84, 0.6, 1.08),
      megaRate: clamp(dda.megaRate != null ? dda.megaRate : 1.1, 0.5, 2.0)
    };

    var st = {
      arenaIdx: arenaIdx,
      arena: ar,
      ws: ar.size,
      t: 0,
      timeLeft: opts.matchTime || MATCH_TIME,
      matchTime: opts.matchTime || MATCH_TIME,
      roundActive: !!opts.roundActive,
      over: false,
      won: false,
      endReason: '',
      stars: 0,
      cfg: cfg,
      rng: rng,
      bumpers: makeBumpers(ar.size),
      pellets: [],
      blobs: [],
      rainbow: null,
      rainbowCd: 7.5 / cfg.megaRate,
      slimes: [],
      player: null,
      lb: [],
      events: [],
      combo: 0,
      comboT: 0,
      nextId: 1
    };

    initWorld(st, opts);
    return st;
  }

  function makeSlime(st, isBot, x, y, mass, name, colorIdx) {
    var r = radius(mass);
    return {
      id: st.nextId++,
      isBot: isBot,
      name: name,
      colorIdx: colorIdx | 0,
      x: x, y: y,
      vx: 0, vy: 0,
      bx: 0, by: 0,
      m: mass,
      r: r,
      dr: r,
      alive: true,
      respawnT: 0,
      dashT: 0,
      dashCd: 0,
      dashX: 1, dashY: 0,
      invuln: 0,
      magnetT: 0,
      dizzyT: 0,
      tx: x, ty: y,
      lx: 0, ly: 0.2,
      sa: 0, sq: 0, wob: 0.04, mouth: 0, rot: 0,
      phase: st.rng() * TAU,
      blink: 0, blinkT: randRange(st.rng, 1.5, 4.2),
      rank: 1,
      eats: 0,
      pellets: 0,
      peakMass: mass,
      bestRank: 99,
      aiT: randRange(st.rng, 0.1, 0.45),
      aiWX: x, aiWY: y, aiWT: 0
    };
  }

  function safeSpot(st, minDistFromPlayer, avoidBumpers) {
    var ws = st.ws, pad = 120, best = null, bestScore = -1e9;
    for (var tries = 0; tries < 18; tries++) {
      var x = randRange(st.rng, pad, ws - pad);
      var y = randRange(st.rng, pad, ws - pad);
      var minD = 1e9;
      if (st.player) {
        var dp = Math.hypot(x - st.player.x, y - st.player.y);
        if (dp < minDistFromPlayer) minD = dp - 500;
        else if (dp < minD) minD = dp;
      }
      if (avoidBumpers) {
        for (var b = 0; b < st.bumpers.length; b++) {
          var db = Math.hypot(x - st.bumpers[b].x, y - st.bumpers[b].y) - st.bumpers[b].r - 60;
          if (db < minD) minD = db;
        }
      }
      for (var i = 0; i < st.slimes.length; i++) {
        var s = st.slimes[i];
        if (!s.alive) continue;
        var ds = Math.hypot(x - s.x, y - s.y) - s.r - 40;
        if (ds < minD) minD = ds;
      }
      if (minD > bestScore) { bestScore = minD; best = { x: x, y: y }; }
      if (minD > 260) break;
    }
    return best || { x: ws * 0.5, y: ws * 0.5 };
  }

  function spawnPellet(st, idx, kind, x, y, init) {
    var ws = st.ws, pad = 56;
    if (x == null || y == null) {
      for (var tries = 0; tries < 8; tries++) {
        x = randRange(st.rng, pad, ws - pad);
        y = randRange(st.rng, pad, ws - pad);
        var ok = true;
        for (var b = 0; b < st.bumpers.length; b++) {
          if (Math.hypot(x - st.bumpers[b].x, y - st.bumpers[b].y) < st.bumpers[b].r + 28) { ok = false; break; }
        }
        if (ok) break;
      }
    }
    var star = kind === 'star';
    var p = {
      x: clamp(x, pad, ws - pad),
      y: clamp(y, pad, ws - pad),
      kind: star ? 'star' : 'normal',
      val: star ? 15 : 4,
      r: star ? 25 : 16,
      col: (st.rng() * PCOLS.length) | 0,
      born: init ? -10 : st.t,
      ph: st.rng() * TAU
    };
    if (idx >= 0 && idx < st.pellets.length) st.pellets[idx] = p;
    else st.pellets.push(p);
    return p;
  }

  function initWorld(st, opts) {
    var ws = st.ws, ar = st.arena;
    var cx = ws * 0.5, cy = ws * 0.5;
    st.player = makeSlime(st, false, cx, cy, START_MASS, 'أنت', 0);
    st.player.invuln = 1.6;
    st.slimes.push(st.player);

    // Welcoming ring of glowing candy pellets right around the player spawn!
    // One sits directly below spawn (+54px) so gliding down grabs instant mass.
    var ringCount = 10;
    for (var k = 0; k < ringCount; k++) {
      var a = Math.PI * 0.5 + (k / ringCount) * TAU;
      var dist = 54 + (k % 2) * 14;
      spawnPellet(st, -1, 'normal', cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, true);
    }
    // Two sparkling Mega-Candy Stars within immediate sight!
    spawnPellet(st, -1, 'star', cx - 135, cy - 110, true);
    spawnPellet(st, -1, 'star', cx + 145, cy - 95, true);

    var remNormal = Math.max(0, ar.pellets - ringCount);
    for (var i = 0; i < remNormal; i++) spawnPellet(st, -1, 'normal', null, null, true);
    var remStars = Math.max(0, ar.stars - 2);
    for (var j = 0; j < remStars; j++) spawnPellet(st, -1, 'star', null, null, true);

    // Spawn colorful bots well away from the player's opening ring
    var used = {};
    for (var b = 0; b < ar.bots; b++) {
      var name = NAMES[b % NAMES.length];
      for (var tries = 0; tries < 20; tries++) {
        var cand = NAMES[(st.rng() * NAMES.length) | 0];
        if (!used[cand]) { name = cand; used[cand] = 1; break; }
      }
      var spot = safeSpot(st, 300, true);
      var m = b < 3 ? randRange(st.rng, 26, 38) : randRange(st.rng, 34, 58);
      var bot = makeSlime(st, true, spot.x, spot.y, m, name, (b % 7) + 1);
      st.slimes.push(bot);
    }

    if (opts.noBots) {
      st.slimes.length = 1;
    }
    updateLeaderboard(st);
  }

  function updateLeaderboard(st) {
    st.lb.length = 0;
    for (var i = 0; i < st.slimes.length; i++) {
      if (st.slimes[i].alive) st.lb.push(st.slimes[i]);
    }
    st.lb.sort(function (a, b) { return b.m - a.m || a.id - b.id; });
    for (var r = 0; r < st.lb.length; r++) {
      st.lb[r].rank = r + 1;
    }
    if (st.player && st.player.alive && st.player.rank < st.player.bestRank) {
      st.player.bestRank = st.player.rank;
    }
  }

  function triggerDash(st, slime, dirX, dirY) {
    if (!slime || !slime.alive || slime.dashCd > 0) return false;
    var len = Math.hypot(dirX, dirY);
    if (len < 0.01) {
      len = Math.hypot(slime.lx, slime.ly);
      if (len < 0.01) { dirX = 1; dirY = 0; }
      else { dirX = slime.lx / len; dirY = slime.ly / len; }
    } else {
      dirX /= len; dirY /= len;
    }
    slime.dashT = DASH_DUR;
    slime.dashCd = DASH_CD;
    slime.dashX = dirX;
    slime.dashY = dirY;
    slime.bx += dirX * 520;
    slime.by += dirY * 520;
    slime.mouth = 1.0;
    slime.sq = 0.34;
    slime.wob = 0.12;
    st.events.push({ type: 'dash', isPlayer: !slime.isBot, x: slime.x, y: slime.y, dx: dirX, dy: dirY, colorIdx: slime.colorIdx });
    return true;
  }

  function scatterBlobs(st, x, y, totalMass, count, colorIdx, ownerId) {
    var each = Math.max(4, totalMass / count);
    for (var i = 0; i < count; i++) {
      if (st.blobs.length >= 90) st.blobs.shift();
      var a = (i / count) * TAU + randRange(st.rng, -0.35, 0.35);
      var sp = randRange(st.rng, 220, 380);
      st.blobs.push({
        x: x + Math.cos(a) * 18,
        y: y + Math.sin(a) * 18,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        m: each,
        r: clamp(11 + Math.sqrt(each) * 1.6, 12, 22),
        col: colorIdx,
        ownerId: ownerId,
        born: st.t,
        life: 14,
        dead: false
      });
    }
  }

  function thinkBot(st, b) {
    var cfg = st.cfg;
    b.aiT = randRange(st.rng, 0.22, 0.44);
    var p = st.player;
    var bestX = b.aiWX, bestY = b.aiWY;
    var fx = 0, fy = 0, flee = false;

    // 1. Check nearby slimes (flee bigger, chase smaller/prey)
    var prey = null, preyD = 340;
    for (var i = 0; i < st.slimes.length; i++) {
      var o = st.slimes[i];
      if (o === b || !o.alive) continue;
      var dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1;
      if (d > 420) continue;
      // Don't bully the player before roundActive or while player is invulnerable
      if (o === p && (!st.roundActive || p.invuln > 0)) {
        if (d < b.r + p.r + 140) { fx -= dx / d * 1.4; fy -= dy / d * 1.4; flee = true; }
        continue;
      }
      if (o.m > b.m * 1.15 && d < b.r + o.r + 170) {
        fx -= dx / d; fy -= dy / d; flee = true;
      } else if (b.m > o.m * 1.18 && o.invuln <= 0 && d < preyD) {
        if (o !== p || st.rng() < cfg.botAggro) { prey = o; preyD = d; }
      }
    }

    if (flee) {
      var fl = Math.hypot(fx, fy) || 1;
      b.tx = clamp(b.x + (fx / fl) * 320, 80, st.ws - 80);
      b.ty = clamp(b.y + (fy / fl) * 320, 80, st.ws - 80);
      return;
    }

    if (prey) {
      b.tx = prey.x; b.ty = prey.y;
      if (preyD < b.r + prey.r + 150 && b.dashCd <= 0 && st.rng() < cfg.botDashChance) {
        triggerDash(st, b, prey.x - b.x, prey.y - b.y);
      }
      return;
    }

    // 2. Rainbow pinata or nearest Mega-Candy / pellet
    if (st.rainbow && Math.hypot(st.rainbow.x - b.x, st.rainbow.y - b.y) < 380) {
      b.tx = st.rainbow.x; b.ty = st.rainbow.y; return;
    }
    var bestScore = -1, bx = null, by = null;
    for (var j = 0; j < st.pellets.length; j++) {
      var pel = st.pellets[j];
      var d2 = Math.abs(pel.x - b.x) + Math.abs(pel.y - b.y);
      if (d2 > 420) continue;
      var sc = (pel.kind === 'star' ? 4.5 : 1) / (d2 + 30);
      if (sc > bestScore) { bestScore = sc; bx = pel.x; by = pel.y; }
    }
    if (bx != null) {
      b.tx = bx; b.ty = by;
    } else {
      if (st.t > b.aiWT) {
        b.aiWX = randRange(st.rng, 160, st.ws - 160);
        b.aiWY = randRange(st.rng, 160, st.ws - 160);
        b.aiWT = st.t + randRange(st.rng, 2.5, 4.5);
      }
      b.tx = bestX; b.ty = bestY;
    }
  }

  function finishMatch(st, reason) {
    if (st.over) return;
    st.over = true;
    st.endReason = reason;
    updateLeaderboard(st);
    var p = st.player;
    var rank = p ? p.rank : 9;
    var mass = p ? p.peakMass : 0;
    st.won = reason === 'crown' || rank <= 3 || mass >= 200;
    if (reason === 'crown' || rank === 1) st.stars = 3;
    else if (rank <= 3 || mass >= 220) st.stars = 2;
    else if (mass >= 110) st.stars = 1;
    else st.stars = 0;
    st.events.push({ type: 'matchEnd', reason: reason, won: st.won, rank: rank, mass: Math.round(mass), stars: st.stars });
  }

  function step(st, dt, input) {
    st.events.length = 0;
    if (st.over) return st.events;
    dt = clamp(dt, 0, 0.05);
    st.t += dt;
    input = input || {};

    if (st.comboT > 0) {
      st.comboT -= dt;
      if (st.comboT <= 0) st.combo = 0;
    }

    // Match timer & rainbow candy pinata spawner
    if (st.roundActive) {
      st.timeLeft = Math.max(0, st.timeLeft - dt);
      if (st.timeLeft <= 0) {
        finishMatch(st, 'time');
        return st.events;
      }
      st.rainbowCd -= dt;
      if (!st.rainbow && st.rainbowCd <= 0) {
        var rSpot = safeSpot(st, 160, true);
        st.rainbow = { x: rSpot.x, y: rSpot.y, r: 32, val: 30, born: st.t, life: 14 };
        st.rainbowCd = 11.0 / st.cfg.megaRate;
        st.events.push({ type: 'rainbowSpawn', x: rSpot.x, y: rSpot.y });
      }
      if (st.rainbow) {
        st.rainbow.life -= dt;
        if (st.rainbow.life <= 0) st.rainbow = null;
      }
    }

    var p = st.player;

    // Player controls
    if (p && p.alive) {
      if (input.dash) {
        var ddx = input.aimX != null ? input.aimX : (input.moveX || p.lx);
        var ddy = input.aimY != null ? input.aimY : (input.moveY || p.ly);
        triggerDash(st, p, ddx, ddy);
      }
      if (st.roundActive && (input.hasTarget || input.moveX || input.moveY)) {
        if (input.moveX || input.moveY) {
          var mLen = Math.hypot(input.moveX, input.moveY) || 1;
          p.tx = p.x + (input.moveX / mLen) * 240;
          p.ty = p.y + (input.moveY / mLen) * 240;
        } else if (input.targetX != null && input.targetY != null) {
          p.tx = input.targetX;
          p.ty = input.targetY;
        }
      } else if (!st.roundActive) {
        p.tx = p.x; p.ty = p.y;
      }
    }

    // Bot AI & respawn
    var maxBotMass = Math.max(90, (p ? p.m : START_MASS) * st.cfg.botMaxRatio);
    for (var i = 0; i < st.slimes.length; i++) {
      var s = st.slimes[i];
      if (!s.alive) {
        if (s.isBot) {
          s.respawnT -= dt;
          if (s.respawnT <= 0) {
            var sp = safeSpot(st, 280, true);
            s.x = sp.x; s.y = sp.y; s.vx = 0; s.vy = 0; s.bx = 0; s.by = 0;
            s.m = randRange(st.rng, 28, Math.min(70, Math.max(36, (p ? p.m : 40) * 0.72)));
            s.r = s.dr = radius(s.m);
            s.alive = true; s.invuln = 1.2; s.dashT = 0; s.dashCd = 0.5; s.dizzyT = 0;
            s.tx = sp.x; s.ty = sp.y;
          }
        }
        continue;
      }
      if (s.isBot) {
        s.aiT -= dt;
        if (s.aiT <= 0) thinkBot(st, s);
      }
    }

    // Move slimes, wall bounce, bumper pillar bounce
    var ws = st.ws;
    var kAccel = Math.min(1, dt * 10);
    var bDec = Math.exp(-5.2 * dt);

    for (var bIdx = 0; bIdx < st.bumpers.length; bIdx++) {
      if (st.bumpers[bIdx].hitT > 0) st.bumpers[bIdx].hitT = Math.max(0, st.bumpers[bIdx].hitT - dt);
    }

    for (var si = 0; si < st.slimes.length; si++) {
      var sl = st.slimes[si];
      if (!sl.alive) continue;
      if (sl.dashT > 0) sl.dashT = Math.max(0, sl.dashT - dt);
      if (sl.dashCd > 0) sl.dashCd = Math.max(0, sl.dashCd - dt);
      if (sl.invuln > 0) sl.invuln = Math.max(0, sl.invuln - dt);
      if (sl.magnetT > 0) sl.magnetT = Math.max(0, sl.magnetT - dt);
      if (sl.dizzyT > 0) sl.dizzyT = Math.max(0, sl.dizzyT - dt);

      var dx = sl.tx - sl.x, dy = sl.ty - sl.y;
      var dist = Math.hypot(dx, dy);
      var spVal = baseSpeed(sl.m) * (sl.isBot ? st.cfg.botSpeedMul : 1.0);
      if (sl.dashT > 0) spVal *= 1.55;
      var factor = dist < 10 ? 0 : Math.min(1, dist / 65);
      var tvx = dist > 0.01 ? (dx / dist) * spVal * factor : 0;
      var tvy = dist > 0.01 ? (dy / dist) * spVal * factor : 0;

      sl.vx += (tvx - sl.vx) * kAccel;
      sl.vy += (tvy - sl.vy) * kAccel;
      var mx = sl.vx + sl.bx, my = sl.vy + sl.by;
      sl.x += mx * dt;
      sl.y += my * dt;
      sl.bx *= bDec;
      sl.by *= bDec;

      // Bouncy jelly arena walls
      var lim = sl.r * 0.85;
      var bouncedWall = false;
      if (sl.x < lim) { sl.x = lim; sl.vx = Math.abs(sl.vx) * 0.65; sl.bx = Math.max(170, Math.abs(sl.bx) * 0.85); bouncedWall = true; }
      else if (sl.x > ws - lim) { sl.x = ws - lim; sl.vx = -Math.abs(sl.vx) * 0.65; sl.bx = -Math.max(170, Math.abs(sl.bx) * 0.85); bouncedWall = true; }
      if (sl.y < lim) { sl.y = lim; sl.vy = Math.abs(sl.vy) * 0.65; sl.by = Math.max(170, Math.abs(sl.by) * 0.85); bouncedWall = true; }
      else if (sl.y > ws - lim) { sl.y = ws - lim; sl.vy = -Math.abs(sl.vy) * 0.65; sl.by = -Math.max(170, Math.abs(sl.by) * 0.85); bouncedWall = true; }
      if (bouncedWall) {
        sl.sq = 0.25; sl.wob = 0.11;
        if (!sl.isBot && st.roundActive) st.events.push({ type: 'wallBounce', x: sl.x, y: sl.y });
      }

      // Bouncy Candy Bumper Pillars
      for (var bi = 0; bi < st.bumpers.length; bi++) {
        var bm = st.bumpers[bi];
        var bdx = sl.x - bm.x, bdy = sl.y - bm.y;
        var bd = Math.hypot(bdx, bdy) || 0.01;
        var minD = sl.r + bm.r;
        if (bd < minD) {
          var nx = bdx / bd, ny = bdy / bd;
          sl.x = bm.x + nx * minD;
          sl.y = bm.y + ny * minD;
          sl.bx = nx * 430;
          sl.by = ny * 430;
          sl.sq = 0.3; sl.wob = 0.13;
          bm.hitT = 0.28;
          if (!sl.isBot && st.roundActive) {
            st.events.push({ type: 'bumper', x: bm.x + nx * bm.r, y: bm.y + ny * bm.r });
          }
        }
      }

      // Visual spring/eyes/blink
      var spd = Math.hypot(mx, my);
      if (spd > 15) sl.sa = Math.atan2(my, mx);
      sl.sq += (Math.min(0.28, spd / 2400 + (sl.dashT > 0 ? 0.16 : 0)) - sl.sq) * Math.min(1, dt * 10);
      sl.rot += sl.vx * dt / Math.max(10, sl.r);
      if (dist > 8) {
        sl.lx += (dx / dist - sl.lx) * Math.min(1, dt * 8);
        sl.ly += (dy / dist - sl.ly) * Math.min(1, dt * 8);
      }
      sl.wob += (0.032 - sl.wob) * Math.min(1, dt * 3.5);
      sl.mouth = Math.max(0, sl.mouth - dt * 2.8);
      sl.blinkT -= dt;
      if (sl.blinkT < 0) {
        sl.blink = 1;
        if (sl.blinkT < -0.12) { sl.blink = 0; sl.blinkT = randRange(st.rng, 2.0, 4.5); }
      }
      sl.r = radius(sl.m);
      sl.dr += (sl.r - sl.dr) * Math.min(1, dt * 10);

      // Gentle DDA mass cap on bots so they never turn into impossible screen-fillers
      if (sl.isBot && sl.m > maxBotMass) {
        sl.m -= (sl.m - maxBotMass) * Math.min(1, dt * 0.45);
      }
      if (sl.m > sl.peakMass) sl.peakMass = sl.m;
    }

    // Eat pellets (plus magnetic pull during Turbo Magnet or Dash-Bite!)
    for (var pi = 0; pi < st.pellets.length; pi++) {
      var pel = st.pellets[pi];
      for (var si2 = 0; si2 < st.slimes.length; si2++) {
        var eater = st.slimes[si2];
        if (!eater.alive) continue;
        // Player only eats once round is active (idle sandbox stays pristine!)
        if (!eater.isBot && !st.roundActive) continue;
        var reach = eater.r + pel.r * 0.55 + (eater.dashT > 0 ? 18 : 0);
        var pdx = pel.x - eater.x, pdy = pel.y - eater.y;
        var d2 = pdx * pdx + pdy * pdy;
        if (eater.magnetT > 0 && d2 < 230 * 230 && d2 > 1) {
          var md = Math.sqrt(d2);
          pel.x -= (pdx / md) * 460 * dt;
          pel.y -= (pdy / md) * 460 * dt;
          pdx = pel.x - eater.x; pdy = pel.y - eater.y;
          d2 = pdx * pdx + pdy * pdy;
        }
        if (d2 < reach * reach) {
          eater.m += pel.val;
          eater.r = radius(eater.m);
          eater.mouth = Math.min(1, eater.mouth + (pel.kind === 'star' ? 0.9 : 0.45));
          eater.pellets++;
          if (eater.m > eater.peakMass) eater.peakMass = eater.m;
          if (!eater.isBot) {
            st.events.push({ type: pel.kind === 'star' ? 'star' : 'pellet', x: pel.x, y: pel.y, val: pel.val, col: pel.col });
          }
          spawnPellet(st, pi, pel.kind, null, null, false);
          break;
        }
      }
    }

    // Eat Rainbow Mega-Candy
    if (st.rainbow) {
      var rb = st.rainbow;
      for (var ri = 0; ri < st.slimes.length; ri++) {
        var rs = st.slimes[ri];
        if (!rs.alive || (!rs.isBot && !st.roundActive)) continue;
        var rReach = rs.r + rb.r;
        var rdx = rb.x - rs.x, rdy = rb.y - rs.y;
        if (rdx * rdx + rdy * rdy < rReach * rReach) {
          rs.m += rb.val;
          rs.r = radius(rs.m);
          rs.magnetT = MAGNET_DUR;
          rs.mouth = 1.0;
          rs.sq = 0.28;
          if (rs.m > rs.peakMass) rs.peakMass = rs.m;
          st.events.push({ type: 'rainbow', isPlayer: !rs.isBot, x: rb.x, y: rb.y, val: rb.val });
          st.rainbow = null;
          break;
        }
      }
    }

    // Update & eat scattered jelly blobs
    var blobDec = Math.exp(-3.6 * dt);
    for (var bl = st.blobs.length - 1; bl >= 0; bl--) {
      var jb = st.blobs[bl];
      jb.life -= dt;
      if (jb.life <= 0) { jb.dead = true; continue; }
      jb.x += jb.vx * dt; jb.y += jb.vy * dt;
      jb.vx *= blobDec; jb.vy *= blobDec;
      jb.x = clamp(jb.x, 30, ws - 30); jb.y = clamp(jb.y, 30, ws - 30);
      for (var sj = 0; sj < st.slimes.length; sj++) {
        var cs = st.slimes[sj];
        if (!cs.alive || (!cs.isBot && !st.roundActive)) continue;
        if (cs.id === jb.ownerId && st.t - jb.born < 0.65) continue;
        var jdx = jb.x - cs.x, jdy = jb.y - cs.y;
        var jReach = cs.r + jb.r * 0.7 + (cs.dashT > 0 ? 16 : 0);
        if (jdx * jdx + jdy * jdy < jReach * jReach) {
          cs.m += jb.m;
          cs.r = radius(cs.m);
          cs.mouth = 0.9;
          if (cs.m > cs.peakMass) cs.peakMass = cs.m;
          jb.dead = true;
          if (!cs.isBot) st.events.push({ type: 'blobEat', x: jb.x, y: jb.y, val: Math.round(jb.m), col: jb.col });
          break;
        }
      }
    }
    var bn = 0;
    for (var bi2 = 0; bi2 < st.blobs.length; bi2++) if (!st.blobs[bi2].dead) st.blobs[bn++] = st.blobs[bi2];
    st.blobs.length = bn;

    // Slime vs Slime Bumper-Dash collisions!
    for (var a = 0; a < st.slimes.length; a++) {
      var sa = st.slimes[a];
      if (!sa.alive) continue;
      for (var b2 = a + 1; b2 < st.slimes.length; b2++) {
        var sb = st.slimes[b2];
        if (!sb.alive) continue;
        var cdx = sb.x - sa.x, cdy = sb.y - sa.y;
        var cd = Math.hypot(cdx, cdy) || 0.01;
        var minDist = sa.r + sb.r;
        if (cd >= minDist) continue;

        var nx = cdx / cd, ny = cdy / cd;
        // Separate cleanly so slimes feel plump & rubbery
        var overlap = (minDist - cd) * 0.55;
        sa.x -= nx * overlap; sa.y -= ny * overlap;
        sb.x += nx * overlap; sb.y += ny * overlap;

        if (!st.roundActive) {
          sa.bx -= nx * 120; sa.by -= ny * 120;
          sb.bx += nx * 120; sb.by += ny * 120;
          continue;
        }

        // Determine if one slime dominates (Dash-Bite grants +15% effective chomp power!)
        var powA = sa.m * (sa.dashT > 0 ? 1.28 : 1.0);
        var powB = sb.m * (sb.dashT > 0 ? 1.28 : 1.0);
        var attacker = null, victim = null;
        if (powA > powB * 1.12 && sb.invuln <= 0) { attacker = sa; victim = sb; }
        else if (powB > powA * 1.12 && sa.invuln <= 0) { attacker = sb; victim = sa; }

        if (attacker && victim) {
          var dirSign = attacker === sa ? 1 : -1;
          if (!victim.isBot) {
            // FORGIVING BUMPER KNOCKBACK on player — ZERO instant death!
            var drop = Math.max(0, Math.min(Math.round(victim.m * 0.25), Math.round(victim.m - MIN_MASS)));
            victim.m = Math.max(MIN_MASS, victim.m - drop);
            victim.r = radius(victim.m);
            victim.invuln = INVULN_DUR;
            victim.dizzyT = 0.65;
            victim.bx = nx * dirSign * 490;
            victim.by = ny * dirSign * 490;
            victim.sq = 0.36; victim.wob = 0.14;
            attacker.bx = -nx * dirSign * 220;
            attacker.by = -ny * dirSign * 220;
            if (drop >= 4) scatterBlobs(st, victim.x, victim.y, drop, 4, victim.colorIdx, victim.id);
            st.events.push({ type: 'playerBump', x: victim.x, y: victim.y, loss: drop, attacker: attacker.name });
          } else {
            // Bot gets chomped or bumper-bitten!
            var fullKo = (!attacker.isBot && (victim.m <= 48 || attacker.m >= victim.m * 1.55)) ||
              (attacker.isBot && attacker.m >= victim.m * 1.65);
            if (fullKo) {
              var gain = Math.round(Math.max(14, victim.m * 0.55));
              attacker.m += gain;
              attacker.r = radius(attacker.m);
              attacker.mouth = 1.0; attacker.sq = 0.3;
              attacker.eats++;
              if (attacker.m > attacker.peakMass) attacker.peakMass = attacker.m;
              victim.alive = false;
              victim.respawnT = 2.2;
              if (!attacker.isBot) {
                st.combo = st.comboT > 0 ? st.combo + 1 : 1;
                st.comboT = 4.2;
                st.events.push({ type: 'chomp', x: victim.x, y: victim.y, gain: gain, name: victim.name, combo: st.combo, colorIdx: victim.colorIdx });
              }
            } else {
              // Juicy Dash-Bite knockback popping big bonus jelly drops!
              var popMass = Math.round(Math.max(10, victim.m * 0.35));
              victim.m = Math.max(24, victim.m - popMass);
              victim.r = radius(victim.m);
              victim.invuln = 1.25;
              victim.dizzyT = 0.9;
              victim.bx = nx * dirSign * 520;
              victim.by = ny * dirSign * 520;
              victim.sq = 0.35; victim.wob = 0.14;
              attacker.mouth = 1.0;
              scatterBlobs(st, victim.x, victim.y, popMass, 4, victim.colorIdx, victim.id);
              if (!attacker.isBot) {
                attacker.m += Math.round(popMass * 0.35);
                attacker.r = radius(attacker.m);
                if (attacker.m > attacker.peakMass) attacker.peakMass = attacker.m;
                st.events.push({ type: 'bite', x: victim.x, y: victim.y, gain: Math.round(popMass * 0.35), name: victim.name, colorIdx: victim.colorIdx });
              }
            }
          }
        } else {
          // Friendly bouncy bumper clack between equal slimes!
          sa.bx -= nx * 240; sa.by -= ny * 240;
          sb.bx += nx * 240; sb.by += ny * 240;
          sa.sq = 0.22; sb.sq = 0.22;
          if (!sa.isBot || !sb.isBot) {
            st.events.push({ type: 'boing', x: (sa.x + sb.x) * 0.5, y: (sa.y + sb.y) * 0.5 });
          }
        }
      }
    }

    updateLeaderboard(st);

    // Check early Crown Victory!
    if (st.roundActive && p && p.alive && p.m >= st.arena.goal && p.rank === 1) {
      finishMatch(st, 'crown');
    }

    return st.events;
  }

  window.BB_ENGINE = {
    ARENA_SIZE: ARENA_SIZE,
    MATCH_TIME: MATCH_TIME,
    START_MASS: START_MASS,
    MIN_MASS: MIN_MASS,
    DASH_CD: DASH_CD,
    DASH_DUR: DASH_DUR,
    INVULN_DUR: INVULN_DUR,
    PCOLS: PCOLS,
    ARENAS: ARENAS,
    NAMES: NAMES,
    radius: radius,
    baseSpeed: baseSpeed,
    create: create,
    step: step,
    triggerDash: triggerDash,
    updateLeaderboard: updateLeaderboard
  };
})();

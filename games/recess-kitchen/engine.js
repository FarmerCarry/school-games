/* Recess Kitchen — Snack Pong Slam! Pure deterministic Canvas 2D engine.
 * Zero DOM, zero external APIs, zero Math.random. Runs identically in browser and Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RK = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var TABLE_L = 176, TABLE_R = 1104, TABLE_T = 82, TABLE_B = 676;
  var TABLE_W = TABLE_R - TABLE_L, TABLE_H = TABLE_B - TABLE_T;
  var MID_X = (TABLE_L + TABLE_R) * 0.5;
  var MID_Y = (TABLE_T + TABLE_B) * 0.5;

  var GOAL_W = 360;
  var GOAL_L = MID_X - GOAL_W * 0.5;
  var GOAL_R = MID_X + GOAL_W * 0.5;

  var P1_Y = 616, P2_Y = 142;
  var PADDLE_HW = 84, PADDLE_HH = 16;
  var PADDLE_SPEED = 780;
  var MOUSE_MAX_SPEED = 1750;
  var FLIP_DUR = 0.24, FLIP_CD = 0.28, FLIP_BUF = 0.12;

  var WIN_GOALS = 3;
  var MATCH_TIME = 40;
  var SAVE_VERSION = 4;

  var SNACK_KINDS = ['burger', 'pizza', 'donut'];

  var MODS = [
    { id: 'normal',       name: 'وجبة طازجة! 🍔',   icon: '🍔', color: '#ff9f1c', chaos: false },
    { id: 'giant_donut',  name: 'دونات عملاقة! 🍩', icon: '🍩', color: '#ff66b2', chaos: true },
    { id: 'double_snack', name: 'وجبتين معاً! 🍔🍕', icon: '🍕', color: '#3ddc84', chaos: true },
    { id: 'bouncy_trays', name: 'صواني نطّاطة! 🥞', icon: '🥞', color: '#ff8a24', chaos: true },
    { id: 'speed_sauce',  name: 'صلصة السرعة! 🌶️',  icon: '🌶️', color: '#ff4757', chaos: true },
    { id: 'golden_x2',    name: 'وجبة ذهبية ×2! ⭐', icon: '⭐', color: '#ffd23f', chaos: true }
  ];
  var ROULETTE_MODS = MODS.filter(function (m) { return m.chaos; });

  var HATS = [
    { id: 'toque',  name: 'قبعة الشيف',  icon: '👨‍🍳', cost: 0 },
    { id: 'burger', name: 'تاج البرغر',   icon: '🍔',  cost: 25 },
    { id: 'pizza',  name: 'بيريه البيتزا', icon: '🍕',  cost: 50 },
    { id: 'donut',  name: 'هالة الدونات', icon: '🍩',  cost: 80 },
    { id: 'pot',    name: 'خوذة القِدر',  icon: '🍳',  cost: 120 },
    { id: 'crown',  name: 'التاج الذهبي', icon: '👑',  cost: 180 }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function modById(id) {
    for (var i = 0; i < MODS.length; i++) if (MODS[i].id === id) return MODS[i];
    return MODS[0];
  }

  function nextRng(w) {
    w.rng = (w.rng + 0x6D2B79F5) >>> 0;
    var t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function modParams(modId) {
    var p = {
      snackR: 30,
      speedMul: 1.0,
      snackCount: 1,
      forceKind: null,
      trays: false,
      spicy: false,
      golden: false,
      points: 1,
      restitution: 1.0
    };
    if (modId === 'giant_donut') {
      p.snackR = 48;
      p.forceKind = 'donut';
      p.restitution = 1.08;
    } else if (modId === 'double_snack') {
      p.snackCount = 2;
      p.snackR = 26;
    } else if (modId === 'bouncy_trays') {
      p.trays = true;
    } else if (modId === 'speed_sauce') {
      p.speedMul = 1.26;
      p.spicy = true;
    } else if (modId === 'golden_x2') {
      p.golden = true;
      p.points = 2;
    }
    return p;
  }

  function makePaddle(side, hat) {
    return {
      side: side, // 0 = bottom (P1), 1 = top (CPU or P2)
      x: MID_X,
      y: side === 0 ? P1_Y : P2_Y,
      vx: 0,
      hw: PADDLE_HW,
      hh: PADDLE_HH,
      flipT: 0,
      cd: 0,
      bufT: 0,
      lunge: 0,
      squashX: 1,
      squashY: 1,
      hat: hat || 0,
      flips: 0,
      slams: 0,
      hits: 0,
      expr: 'happy',
      exprT: 0
    };
  }

  function makeSnack(w, index, total, params, hovering) {
    var kind = params.forceKind || SNACK_KINDS[(w.serveNum + index) % SNACK_KINDS.length];
    var spread = total > 1 ? (index === 0 ? -120 : 120) : 0;
    var r = params.snackR;
    // Serve gently toward P1 on opening so the child gets the first crisp hit!
    var dirY = (w.serveNum % 2 === 1 || w.lastScorer === 1) ? 1 : -1;
    if (w.serveNum === 1 && !w.duo) dirY = 1; // Always serve toward P1 on serve 1 in solo
    var baseSp = 430 * params.speedMul;
    var ang = (nextRng(w) - 0.5) * 0.52;
    if (total > 1) ang = index === 0 ? -0.34 : 0.34;
    return {
      id: ++w.nextSnackId,
      kind: kind,
      x: MID_X + spread,
      y: MID_Y + (total > 1 ? (index === 0 ? 14 : -14) : 0),
      vx: hovering ? 0 : Math.sin(ang) * baseSp,
      vy: hovering ? 0 : dirY * Math.cos(ang) * baseSp,
      r: r,
      z: hovering ? 16 : 26,
      vz: hovering ? 0 : 180,
      rot: 0,
      vrot: hovering ? 1.4 : (nextRng(w) - 0.5) * 6,
      hitCd: 0,
      lastHit: -1,
      slam: false,
      golden: params.golden || w.suddenDeath,
      squashX: 1,
      squashY: 1,
      trail: []
    };
  }

  function makeTrays(enabled) {
    if (!enabled) return [];
    return [
      { x: TABLE_L + 178, y: MID_Y, r: 42, pop: 0 },
      { x: TABLE_R - 178, y: MID_Y, r: 42, pop: 0 }
    ];
  }

  function setupServe(w, modId, hovering) {
    w.mod = modId;
    w.params = modParams(modId);
    w.serveNum++;
    for (var i = 0; i < 2; i++) {
      var old = w.paddles[i];
      var p = makePaddle(i, old ? old.hat : (i === 0 ? w.p1Hat : w.p2Hat));
      if (old) {
        p.flips = old.flips;
        p.slams = old.slams;
        p.hits = old.hits;
        if (!hovering) p.x = clamp(old.x, TABLE_L + p.hw + 8, TABLE_R - p.hw - 8);
      }
      w.paddles[i] = p;
    }
    w.trays = makeTrays(w.params.trays);
    w.snacks = [];
    var count = w.suddenDeath ? 1 : w.params.snackCount;
    for (var k = 0; k < count; k++) {
      w.snacks.push(makeSnack(w, k, count, w.params, !!hovering));
    }
    w.aiTimer = 0;
    w.aiTargetX = MID_X;
    w.aiWantFlip = false;
  }

  function pickNextMod(w, excludeId) {
    if (w.suddenDeath) return 'golden_x2';
    var pool = ROULETTE_MODS.filter(function (m) { return m.id !== excludeId; });
    var idx = Math.floor(nextRng(w) * pool.length);
    return pool[idx].id;
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 1337) >>> 0;
    var dda = clamp(opts.dda != null ? opts.dda : 0.28, 0, 1);
    var p1Hat = clamp((opts.hat | 0), 0, HATS.length - 1);
    var p2Hat = opts.p2Hat != null ? clamp(opts.p2Hat | 0, 0, HATS.length - 1) : ((seed % (HATS.length - 1)) + 1);
    var waitStart = opts.waitStart !== false;
    var startMod = opts.mod || 'normal';
    var w = {
      seed: seed,
      rng: seed || 1,
      duo: !!opts.duo,
      dda: dda,
      phase: waitStart ? 'ready' : 'play', // 'ready' | 'play' | 'goal' | 'over'
      time: 0,
      idleTime: 0,
      timeLeft: MATCH_TIME,
      goals: [0, 0],
      winGoals: opts.winGoals || WIN_GOALS,
      serveNum: 0,
      nextSnackId: 0,
      mod: startMod,
      nextMod: startMod,
      goalTimer: 0,
      rouletteT: 0,
      rouletteIdx: 0,
      lastScorer: -1,
      lastGoalPts: 1,
      suddenDeath: false,
      over: false,
      winner: -1,
      rally: 0,
      bestRally: 0,
      humanFlips: 0,
      humanSlams: 0,
      humanMoves: 0,
      atStart: true,
      p1Hat: p1Hat,
      p2Hat: p2Hat,
      paddles: [],
      snacks: [],
      trays: [],
      params: modParams(startMod),
      goalChomp: [0, 0],
      aiTimer: 0,
      aiTargetX: MID_X,
      aiWantFlip: false,
      prevFlip: [false, false],
      result: null
    };
    setupServe(w, startMod, waitStart);
    return w;
  }

  function launchReadyServe(w, evs) {
    if (w.phase !== 'ready') return;
    w.phase = 'play';
    w.atStart = false;
    var p = w.params;
    var baseSp = 435 * p.speedMul;
    for (var i = 0; i < w.snacks.length; i++) {
      var s = w.snacks[i];
      var ang = w.snacks.length > 1 ? (i === 0 ? -0.34 : 0.34) : ((nextRng(w) - 0.5) * 0.42);
      s.vx = Math.sin(ang) * baseSp;
      s.vy = Math.cos(ang) * baseSp; // Serve cleanly toward P1!
      s.vz = 220;
      s.vrot = (i % 2 === 0 ? 5 : -5);
    }
    evs.push({ type: 'serve', mod: w.mod });
  }

  function triggerFlip(w, pad, evs, isHuman) {
    if (pad.cd > 0) return false;
    pad.flipT = FLIP_DUR;
    pad.cd = FLIP_CD;
    pad.bufT = 0;
    pad.lunge = 1.0;
    pad.squashX = 1.24;
    pad.squashY = 0.78;
    pad.expr = 'focus';
    pad.exprT = 0.32;
    pad.flips++;
    if (isHuman) {
      w.humanFlips++;
      w.atStart = false;
    }
    var hitAny = tryFlipSlam(w, pad, evs, isHuman);
    if (!hitAny) {
      evs.push({ type: 'flip', side: pad.side, x: pad.x, y: pad.y });
    }
    return true;
  }

  function tryFlipSlam(w, pad, evs, isHuman) {
    var dirY = pad.side === 0 ? -1 : 1; // P1 slams UP (-1), P2 slams DOWN (+1)
    var p = w.params;
    var slammed = false;
    for (var i = 0; i < w.snacks.length; i++) {
      var s = w.snacks[i];
      if (s.hitCd > 0) continue;
      var dx = s.x - pad.x;
      var forward = (s.y - pad.y) * dirY; // Positive = in front of spatula toward center
      if (Math.abs(dx) <= pad.hw + s.r + 22 && forward >= -pad.hh - s.r * 0.6 && forward <= 104 + s.r) {
        var rel = clamp(dx / (pad.hw + 14), -1, 1);
        // Gentle target assist toward rival's open goal while respecting player's angle!
        var aimToGoalX = clamp((MID_X - s.x) / 520, -0.42, 0.42);
        var angle = clamp(rel * 0.78 + aimToGoalX * 0.25 + clamp(pad.vx / 1800, -0.25, 0.25), -0.82, 0.82);
        var slamSp = 840 * p.speedMul;
        if (!w.duo && pad.side === 1 && w.dda < 0.45) {
          slamSp *= lerp(0.76, 0.94, w.dda / 0.45);
        }
        s.vx = Math.sin(angle) * slamSp;
        s.vy = dirY * Math.cos(angle) * slamSp;
        s.vz = 560;
        s.z = Math.max(s.z, 8);
        s.vrot = (angle >= 0 ? 1 : -1) * 14;
        s.hitCd = 0.14;
        s.lastHit = pad.side;
        s.slam = true;
        s.squashX = 1.36;
        s.squashY = 0.70;
        pad.slams++;
        pad.hits++;
        pad.expr = 'wow';
        pad.exprT = 0.42;
        w.rally++;
        if (w.rally > w.bestRally) w.bestRally = w.rally;
        if (isHuman) w.humanSlams++;
        evs.push({
          type: 'slam',
          side: pad.side,
          x: s.x,
          y: s.y,
          power: 1.0,
          rally: w.rally,
          golden: s.golden,
          kind: s.kind
        });
        slammed = true;
      }
    }
    return slammed;
  }

  function stepCpuAI(w, dt) {
    var pad = w.paddles[1];
    var skill = w.dda;
    var lead = w.goals[1] - w.goals[0];
    if (lead > 0 && skill < 0.6) {
      skill = Math.max(0.05, skill - lead * 0.14);
    } else if (lead <= -2 && skill >= 0.4) {
      skill = Math.min(0.95, skill + 0.12);
    }

    // Reaction cadence: 0.55s gentle rookie -> 0.16s spicy chef
    var react = lerp(0.55, 0.16, skill);
    var maxSp = lerp(330, 740, skill) * w.params.speedMul;
    var errRange = lerp(88, 14, skill);
    var slamProb = lerp(0.18, 0.76, skill);

    w.aiTimer -= dt;
    if (w.aiTimer <= 0) {
      w.aiTimer = react * (0.85 + nextRng(w) * 0.30);
      // Choose most threatening snack (closest to top goal or moving upward)
      var best = w.snacks[0] || null;
      var bestScore = -1e9;
      for (var i = 0; i < w.snacks.length; i++) {
        var s = w.snacks[i];
        var sc = (TABLE_B - s.y) + (s.vy < 0 ? 340 : 0);
        if (sc > bestScore) { bestScore = sc; best = s; }
      }
      if (best) {
        var predX = best.x;
        if (best.vy < -40) {
          var tToTop = clamp((best.y - P2_Y) / Math.max(120, -best.vy), 0, 0.9);
          predX = best.x + best.vx * tToTop * lerp(0.28, 0.85, skill);
          // Single rail reflection awareness on higher skill
          if (predX < TABLE_L + 30) predX = TABLE_L + 30 + (TABLE_L + 30 - predX) * 0.5;
          if (predX > TABLE_R - 30) predX = TABLE_R - 30 - (predX - (TABLE_R - 30)) * 0.5;
        } else {
          predX = lerp(MID_X, best.x, 0.45);
        }
        var err = (nextRng(w) - 0.5) * 2 * errRange;
        w.aiTargetX = clamp(predX + err, TABLE_L + pad.hw + 10, TABLE_R - pad.hw - 10);
        var closeY = best.y - P2_Y;
        var closeX = Math.abs(best.x - pad.x);
        w.aiWantFlip = closeY > -10 && closeY < 105 && closeX < pad.hw + best.r + 12 && best.vy < 40 && nextRng(w) < slamProb;
      } else {
        w.aiTargetX = MID_X;
        w.aiWantFlip = false;
      }
    }

    var diff = w.aiTargetX - pad.x;
    var stepX = clamp(diff * 8.5, -maxSp, maxSp);
    if (Math.abs(diff) < 5) stepX = 0;
    pad.vx = stepX;
    pad.x = clamp(pad.x + stepX * dt, TABLE_L + pad.hw + 8, TABLE_R - pad.hw - 8);
    return w.aiWantFlip;
  }

  function stepPaddleControl(w, pad, dt, dir, targetX, isHuman) {
    var minX = TABLE_L + pad.hw + 8;
    var maxX = TABLE_R - pad.hw - 8;
    var oldX = pad.x;
    var speed = PADDLE_SPEED * w.params.speedMul;

    if (dir !== 0) {
      pad.vx = dir * speed;
      pad.x = clamp(pad.x + pad.vx * dt, minX, maxX);
    } else if (targetX != null && Number.isFinite(targetX)) {
      var clamped = clamp(targetX, minX, maxX);
      var dx = clamped - pad.x;
      var maxMove = MOUSE_MAX_SPEED * dt;
      var move = clamp(dx, -maxMove, maxMove);
      pad.x = clamp(pad.x + move, minX, maxX);
      pad.vx = dt > 0 ? move / dt : 0;
    } else {
      pad.vx *= Math.pow(0.72, dt * 60);
      if (Math.abs(pad.vx) < 4) pad.vx = 0;
    }

    if (isHuman && Math.abs(pad.x - oldX) > 0.5) {
      w.humanMoves++;
    }
  }

  function stepPaddleTimers(w, pad, dt, evs, isHuman) {
    pad.cd = Math.max(0, pad.cd - dt);
    pad.flipT = Math.max(0, pad.flipT - dt);
    pad.bufT = Math.max(0, pad.bufT - dt);
    pad.lunge = Math.max(0, pad.lunge - dt * 5.2);
    if (pad.exprT > 0) {
      pad.exprT -= dt;
      if (pad.exprT <= 0) pad.expr = 'happy';
    }
    pad.squashX = lerp(pad.squashX, 1, Math.min(1, dt * 12));
    pad.squashY = lerp(pad.squashY, 1, Math.min(1, dt * 12));

    // Active flip window can catch snacks entering the arc during the swing!
    if (pad.flipT > 0.04 && w.phase === 'play') {
      tryFlipSlam(w, pad, evs, isHuman);
    }
    // Buffered flip fires as soon as cooldown ends
    if (pad.bufT > 0 && pad.cd <= 0 && w.phase === 'play') {
      triggerFlip(w, pad, evs, isHuman);
    }
  }

  function finishMatch(w, evs) {
    w.phase = 'over';
    w.over = true;
    w.winner = w.goals[0] >= w.goals[1] ? 0 : 1;
    var won = w.winner === 0;
    var coins = 15 + w.goals[0] * 15 + (won ? 25 : 5);
    w.result = {
      won: won,
      winner: w.winner,
      goals: [w.goals[0], w.goals[1]],
      score: w.goals[0],
      coins: coins,
      slams: w.paddles[0].slams,
      hits: w.paddles[0].hits,
      bestRally: w.bestRally,
      duo: w.duo
    };
    evs.push({ type: 'matchEnd', result: w.result });
  }

  function stepSnacks(w, dt, evs) {
    var p = w.params;
    var maxSp = 1080 * p.speedMul;
    var minVy = 260 * p.speedMul;

    for (var ti = 0; ti < w.trays.length; ti++) {
      w.trays[ti].pop = Math.max(0, w.trays[ti].pop - dt * 5);
    }

    for (var i = 0; i < w.snacks.length; i++) {
      var s = w.snacks[i];
      s.hitCd = Math.max(0, s.hitCd - dt);
      s.squashX = lerp(s.squashX, 1, Math.min(1, dt * 11));
      s.squashY = lerp(s.squashY, 1, Math.min(1, dt * 11));

      // Visual aerial flip-hop height physics (z >= 0)
      if (s.z > 0 || s.vz !== 0) {
        s.vz -= 1650 * dt;
        s.z += s.vz * dt;
        if (s.z <= 0) {
          s.z = 0;
          if (Math.abs(s.vz) > 170) {
            s.vz = -s.vz * 0.42;
            s.squashX = 1.18; s.squashY = 0.84;
          } else {
            s.vz = 0;
          }
        }
      }

      // Gentle deceleration of slam burst back toward crisp pong speed
      var curSp = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1;
      if (s.slam && curSp > 680 * p.speedMul) {
        var damp = Math.pow(0.992, dt * 60);
        s.vx *= damp;
        s.vy *= damp;
      }

      // Keep vertical progress lively so snack never stalls horizontally
      if (Math.abs(s.vy) < minVy) {
        s.vy = (s.vy >= 0 ? 1 : -1) * minVy;
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vrot * dt;

      // Trail for fast/slam/golden snacks
      if (s.slam || s.golden || p.spicy || curSp > 620) {
        s.trail.push({ x: s.x, y: s.y - s.z * 0.55 });
        if (s.trail.length > 8) s.trail.shift();
      } else if (s.trail.length) {
        s.trail.shift();
      }

      // Left / Right counter rail bounces
      if (s.x - s.r < TABLE_L) {
        s.x = TABLE_L + s.r;
        s.vx = Math.abs(s.vx) * p.restitution;
        s.vrot = -s.vrot;
        s.squashX = 0.78; s.squashY = 1.24;
        evs.push({ type: 'wall', x: TABLE_L, y: s.y });
      } else if (s.x + s.r > TABLE_R) {
        s.x = TABLE_R - s.r;
        s.vx = -Math.abs(s.vx) * p.restitution;
        s.vrot = -s.vrot;
        s.squashX = 0.78; s.squashY = 1.24;
        evs.push({ type: 'wall', x: TABLE_R, y: s.y });
      }

      // Bouncy Cafeteria Trays (bouncy_trays modifier!)
      for (var bi = 0; bi < w.trays.length; bi++) {
        var tr = w.trays[bi];
        var tdx = s.x - tr.x, tdy = s.y - tr.y;
        var td = Math.sqrt(tdx * tdx + tdy * tdy) || 0.001;
        var tMin = s.r + tr.r;
        if (td < tMin) {
          var tnx = tdx / td, tny = tdy / td;
          s.x = tr.x + tnx * (tMin + 2);
          s.y = tr.y + tny * (tMin + 2);
          var spOut = clamp(curSp * 1.14 + 140, 560 * p.speedMul, maxSp);
          s.vx = tnx * spOut;
          s.vy = tny * spOut;
          if (Math.abs(s.vy) < minVy) s.vy = (tny >= 0 ? 1 : -1) * minVy;
          s.vz = 320;
          s.vrot = (tnx >= 0 ? 11 : -11);
          s.squashX = 1.30; s.squashY = 0.74;
          tr.pop = 1.0;
          evs.push({ type: 'tray', x: tr.x + tnx * tr.r, y: tr.y + tny * tr.r });
        }
      }

      // Paddle spatula bounce collisions (guaranteed forward return — ZERO own-goals!)
      for (var pi = 0; pi < 2; pi++) {
        var pad = w.paddles[pi];
        var dirY = pi === 0 ? -1 : 1; // 0 sends UP, 1 sends DOWN
        var nearestX = clamp(s.x, pad.x - pad.hw, pad.x + pad.hw);
        var nearestY = clamp(s.y, pad.y - pad.hh, pad.y + pad.hh);
        var cdx = s.x - nearestX, cdy = s.y - nearestY;
        var distSq = cdx * cdx + cdy * cdy;
        if (distSq <= s.r * s.r) {
          // Push cleanly onto opponent-facing edge of spatula
          s.y = pad.y + dirY * (pad.hh + s.r + 2);
          var rel = clamp((s.x - pad.x) / pad.hw, -1, 1);
          var isSlamWindow = pad.flipT > 0.02;
          var angle = clamp(rel * 0.85 + clamp(pad.vx / 2200, -0.22, 0.22), -0.92, 0.92);
          var retSp = isSlamWindow
            ? 840 * p.speedMul
            : clamp(curSp * 1.05 + 35, 530 * p.speedMul, 820 * p.speedMul);
          if (!w.duo && pi === 1 && w.dda < 0.45) {
            retSp *= lerp(0.80, 0.96, w.dda / 0.45);
          }
          s.vx = Math.sin(angle) * retSp;
          s.vy = dirY * Math.cos(angle) * retSp;
          s.vz = isSlamWindow ? 540 : 260;
          s.vrot = (rel >= 0 ? 1 : -1) * (isSlamWindow ? 14 : 7);
          s.slam = isSlamWindow;
          s.squashX = 1.28; s.squashY = 0.76;
          pad.squashX = 1.18; pad.squashY = 0.84;
          if (s.hitCd <= 0) {
            s.hitCd = 0.10;
            s.lastHit = pi;
            pad.hits++;
            if (isSlamWindow) {
              pad.slams++;
              if (pi === 0 || w.duo) w.humanSlams++;
            }
            w.rally++;
            if (w.rally > w.bestRally) w.bestRally = w.rally;
            evs.push({
              type: isSlamWindow ? 'slam' : 'hit',
              side: pi,
              x: s.x,
              y: s.y,
              power: isSlamWindow ? 1.0 : 0.62,
              rally: w.rally,
              golden: s.golden,
              kind: s.kind
            });
          }
        }
      }

      // Snack vs snack collision in double_snack mode
      for (var j = i + 1; j < w.snacks.length; j++) {
        var b = w.snacks[j];
        var sdx = b.x - s.x, sdy = b.y - s.y;
        var sd = Math.sqrt(sdx * sdx + sdy * sdy) || 0.001;
        var sMin = s.r + b.r;
        if (sd < sMin) {
          var snx = sdx / sd, sny = sdy / sd;
          var ov = (sMin - sd) * 0.5;
          s.x -= snx * ov; s.y -= sny * ov;
          b.x += snx * ov; b.y += sny * ov;
          var tvx = s.vx; s.vx = b.vx; b.vx = tvx;
          var tvy = s.vy; s.vy = b.vy; b.vy = tvy;
        }
      }

      // Clamp max velocity
      var spNow = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      if (spNow > maxSp) {
        s.vx = (s.vx / spNow) * maxSp;
        s.vy = (s.vy / spNow) * maxSp;
      }

      // Top & Bottom goal/rail check!
      // Inside goal opening [GOAL_L, GOAL_R] => SCORE! Outside => crisp corner bumper bounce!
      var inGoalX = s.x > GOAL_L + s.r * 0.25 && s.x < GOAL_R - s.r * 0.25;
      var scoredBy = -1;

      if (s.y - s.r < TABLE_T) {
        if (inGoalX) {
          if (s.y < TABLE_T - s.r * 0.1) scoredBy = 0; // P1 scored in TOP rival goal!
        } else {
          s.y = TABLE_T + s.r;
          s.vy = Math.abs(s.vy) * p.restitution;
          s.squashX = 1.22; s.squashY = 0.80;
          evs.push({ type: 'wall', x: s.x, y: TABLE_T });
        }
      } else if (s.y + s.r > TABLE_B) {
        if (inGoalX) {
          if (s.y > TABLE_B + s.r * 0.1) scoredBy = 1; // Rival/P2 scored in BOTTOM goal!
        } else {
          s.y = TABLE_B - s.r;
          s.vy = -Math.abs(s.vy) * p.restitution;
          s.squashX = 1.22; s.squashY = 0.80;
          evs.push({ type: 'wall', x: s.x, y: TABLE_B });
        }
      }

      if (scoredBy !== -1) {
        var pts = s.golden ? 2 : p.points;
        if (w.suddenDeath) pts = 1;
        w.goals[scoredBy] += pts;
        w.lastScorer = scoredBy;
        w.lastGoalPts = pts;
        w.goalChomp[1 - scoredBy] = 1.0;
        w.paddles[scoredBy].expr = 'cheer'; w.paddles[scoredBy].exprT = 1.2;
        w.paddles[1 - scoredBy].expr = 'dizzy'; w.paddles[1 - scoredBy].exprT = 1.2;
        w.rally = 0;

        if (w.suddenDeath || w.goals[0] >= w.winGoals || w.goals[1] >= w.winGoals) {
          evs.push({ type: 'goal', scorer: scoredBy, points: pts, golden: s.golden, x: s.x, y: clamp(s.y, TABLE_T, TABLE_B), matchWinning: true });
          finishMatch(w, evs);
          return;
        }

        w.phase = 'goal';
        w.goalTimer = 0.95;
        w.rouletteT = 0;
        w.nextMod = pickNextMod(w, w.mod);
        evs.push({ type: 'goal', scorer: scoredBy, points: pts, golden: s.golden, x: s.x, y: clamp(s.y, TABLE_T, TABLE_B), nextMod: w.nextMod });
        return;
      }
    }
  }

  function step(w, dt, input) {
    dt = clamp(dt || 0, 0, 0.05);
    input = input || {};
    var evs = [];
    if (w.over) return evs;

    w.goalChomp[0] = Math.max(0, w.goalChomp[0] - dt * 2.5);
    w.goalChomp[1] = Math.max(0, w.goalChomp[1] - dt * 2.5);

    var p1Dir = clamp(input.p1Dir || 0, -1, 1);
    var p2Dir = clamp(input.p2Dir || 0, -1, 1);
    var p1FlipHeld = !!input.p1Flip;
    var p2FlipHeld = !!input.p2Flip;
    var p1FlipEdge = (p1FlipHeld && !w.prevFlip[0]) || !!input.p1FlipPress;
    var p2FlipEdge = (p2FlipHeld && !w.prevFlip[1]) || !!input.p2FlipPress;
    w.prevFlip[0] = p1FlipHeld;
    w.prevFlip[1] = p2FlipHeld;

    // Zero-friction Ready-to-Serve state: live canteen table waits silently until first player input!
    if (w.phase === 'ready') {
      w.idleTime += dt;
      for (var si = 0; si < w.snacks.length; si++) {
        w.snacks[si].rot += 1.4 * dt;
        w.snacks[si].z = 16 + Math.sin(w.idleTime * 4.5 + si) * 6;
      }
      var anyStartInput = p1Dir !== 0 || p1FlipEdge ||
        (input.p1TargetX != null && Number.isFinite(input.p1TargetX)) ||
        (w.duo && (p2Dir !== 0 || p2FlipEdge));

      if (!anyStartInput) return evs;

      launchReadyServe(w, evs);
    }

    w.time += dt;

    if (w.phase === 'goal') {
      w.goalTimer -= dt;
      w.rouletteT += dt;
      if (w.goalTimer > 0.30) {
        w.rouletteIdx = Math.floor(w.rouletteT * 18) % ROULETTE_MODS.length;
      } else {
        for (var ri = 0; ri < ROULETTE_MODS.length; ri++) {
          if (ROULETTE_MODS[ri].id === w.nextMod) { w.rouletteIdx = ri; break; }
        }
      }
      // Keep paddles controllable during goal break for responsive feel!
      stepPaddleControl(w, w.paddles[0], dt, p1Dir, input.p1TargetX, true);
      if (w.duo) stepPaddleControl(w, w.paddles[1], dt, p2Dir, null, true);
      if (w.goalTimer <= 0) {
        w.phase = 'play';
        setupServe(w, w.nextMod, false);
        evs.push({ type: 'serve', mod: w.mod });
      }
      return evs;
    }

    // Countdown timer (tie enters Golden Snack Sudden Death)
    if (!w.suddenDeath) {
      w.timeLeft = Math.max(0, w.timeLeft - dt);
      if (w.timeLeft <= 0) {
        if (w.goals[0] === w.goals[1]) {
          w.suddenDeath = true;
          setupServe(w, 'golden_x2', false);
          evs.push({ type: 'suddenDeath' });
          return evs;
        } else {
          finishMatch(w, evs);
          return evs;
        }
      }
    }

    // P1 direct slide + Flip-Shot
    stepPaddleControl(w, w.paddles[0], dt, p1Dir, input.p1TargetX, true);
    if (p1FlipEdge) {
      w.paddles[0].bufT = FLIP_BUF;
      triggerFlip(w, w.paddles[0], evs, true);
    }

    // P2 (2P human) OR Rival CPU (1P)
    if (w.duo) {
      stepPaddleControl(w, w.paddles[1], dt, p2Dir, null, true);
      if (p2FlipEdge) {
        w.paddles[1].bufT = FLIP_BUF;
        triggerFlip(w, w.paddles[1], evs, true);
      }
    } else {
      var wantCpuFlip = stepCpuAI(w, dt);
      if (wantCpuFlip && w.paddles[1].cd <= 0) {
        triggerFlip(w, w.paddles[1], evs, false);
      }
    }

    stepPaddleTimers(w, w.paddles[0], dt, evs, true);
    stepPaddleTimers(w, w.paddles[1], dt, evs, w.duo);
    stepSnacks(w, dt, evs);
    return evs;
  }

  function defaultSave() {
    return { v: SAVE_VERSION, coins: 0, hats: [0], hat: 0, wins: 0, matches: 0, bestGoals: 0, duoWins: [0, 0] };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return d;
    d.coins = Math.max(0, raw.coins | 0);
    d.wins = Math.max(0, raw.wins | 0);
    d.matches = Math.max(0, raw.matches | 0);
    d.bestGoals = Math.max(0, raw.bestGoals | 0);
    if (Array.isArray(raw.hats)) {
      var seen = { 0: true }, out = [0];
      for (var i = 0; i < raw.hats.length; i++) {
        var id = raw.hats[i] | 0;
        if (id >= 0 && id < HATS.length && !seen[id]) { seen[id] = true; out.push(id); }
      }
      d.hats = out;
    }
    var h = raw.hat | 0;
    d.hat = d.hats.indexOf(h) !== -1 ? h : 0;
    if (Array.isArray(raw.duoWins) && raw.duoWins.length === 2) {
      d.duoWins = [Math.max(0, raw.duoWins[0] | 0), Math.max(0, raw.duoWins[1] | 0)];
    }
    return d;
  }

  function buyHat(save, idx) {
    if (idx < 0 || idx >= HATS.length) return 'invalid';
    if (save.hats.indexOf(idx) !== -1) {
      save.hat = idx;
      return 'equip';
    }
    var cost = HATS[idx].cost;
    if (save.coins < cost) return 'poor';
    save.coins -= cost;
    save.hats.push(idx);
    save.hat = idx;
    return 'buy';
  }

  function applyResult(save, res) {
    if (!save || !res) return save;
    save.matches = (save.matches | 0) + 1;
    if (res.duo) {
      save.duoWins[res.winner] = (save.duoWins[res.winner] | 0) + 1;
      save.coins = (save.coins | 0) + 15;
    } else {
      if (res.won) save.wins = (save.wins | 0) + 1;
      if (res.goals[0] > save.bestGoals) save.bestGoals = res.goals[0];
      save.coins = (save.coins | 0) + (res.coins | 0);
    }
    return save;
  }

  function publicState(w, screen) {
    return {
      screen: screen,
      mode: w.duo ? 'duo' : 'solo',
      phase: w.phase,
      time: Math.round(w.time * 100) / 100,
      timeLeft: Math.round(w.timeLeft * 10) / 10,
      goals: [w.goals[0], w.goals[1]],
      winGoals: w.winGoals,
      mod: w.mod,
      suddenDeath: w.suddenDeath,
      over: w.over,
      winner: w.winner,
      rally: w.rally,
      flips: w.humanFlips,
      slams: w.humanSlams,
      moves: w.humanMoves,
      paddleX: Math.round(w.paddles[0].x),
      atStart: w.atStart,
      paddles: w.paddles.map(function (p) {
        return { x: Math.round(p.x), y: Math.round(p.y), flips: p.flips, slams: p.slams, hits: p.hits };
      }),
      snacks: w.snacks.map(function (s) {
        return { x: Math.round(s.x), y: Math.round(s.y), kind: s.kind, r: s.r, golden: s.golden, slam: s.slam };
      })
    };
  }

  return {
    W: W, H: H,
    TABLE_L: TABLE_L, TABLE_R: TABLE_R, TABLE_T: TABLE_T, TABLE_B: TABLE_B,
    TABLE_W: TABLE_W, TABLE_H: TABLE_H, MID_X: MID_X, MID_Y: MID_Y,
    GOAL_L: GOAL_L, GOAL_R: GOAL_R, GOAL_W: GOAL_W,
    P1_Y: P1_Y, P2_Y: P2_Y, PADDLE_HW: PADDLE_HW, PADDLE_HH: PADDLE_HH,
    WIN_GOALS: WIN_GOALS, MATCH_TIME: MATCH_TIME, SAVE_VERSION: SAVE_VERSION,
    MODS: MODS, ROULETTE_MODS: ROULETTE_MODS, HATS: HATS,
    modById: modById,
    modParams: modParams,
    pickNextMod: pickNextMod,
    create: create,
    step: step,
    defaultSave: defaultSave,
    loadSave: loadSave,
    buyHat: buyHat,
    applyResult: applyResult,
    publicState: publicState
  };
});

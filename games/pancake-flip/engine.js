/* Pancake Flip (فطائر السماء) — Auto-Catch Sky Pancake Stacker Engine.
 * Pure deterministic JS state machine: zero DOM, zero Kit, zero randomness, zero storage. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PF = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var COUNTER_Y = 612;
  var PLATE_Y = 552;
  var MIN_X = 160, MAX_X = 1120;
  var BEAR_SPEED = 780;
  var STACK_STEP = 19;
  var TARGET_STACK = 10;
  var GRAV = 980;
  var FEVER_DURATION = 7.0;
  var SAVE_VERSION = 2;

  // 10 snappy 25-30s kitchen stages, each aiming for a towering 10-pancake stack!
  var ORDERS = [
    { id: 1,  name: 'فطور الصباح',          dur: 30, targetStack: 10, dropCadence: 1.44, fallSpeed: 215, breeze: 0,  reward: 25 },
    { id: 2,  name: 'شلال العسل',           dur: 30, targetStack: 10, dropCadence: 1.38, fallSpeed: 228, breeze: 14, reward: 30 },
    { id: 3,  name: 'فراولة طائرة',         dur: 29, targetStack: 10, dropCadence: 1.32, fallSpeed: 240, breeze: 20, reward: 35 },
    { id: 4,  name: 'غيمة الكريمة',         dur: 29, targetStack: 10, dropCadence: 1.26, fallSpeed: 252, breeze: 26, reward: 40 },
    { id: 5,  name: 'زبدة ذهبية',           dur: 28, targetStack: 10, dropCadence: 1.22, fallSpeed: 264, breeze: 32, reward: 45 },
    { id: 6,  name: 'نسيم الشروق',          dur: 28, targetStack: 10, dropCadence: 1.18, fallSpeed: 274, breeze: 38, reward: 50 },
    { id: 7,  name: 'برج التوت',            dur: 27, targetStack: 10, dropCadence: 1.14, fallSpeed: 284, breeze: 44, reward: 55 },
    { id: 8,  name: 'مقهى الغيوم',          dur: 27, targetStack: 10, dropCadence: 1.10, fallSpeed: 294, breeze: 50, reward: 60 },
    { id: 9,  name: 'شهاب الفطائر',         dur: 26, targetStack: 10, dropCadence: 1.05, fallSpeed: 304, breeze: 56, reward: 70 },
    { id: 10, name: 'وليمة السماء الملكية', dur: 26, targetStack: 10, dropCadence: 1.00, fallSpeed: 314, breeze: 62, reward: 95 }
  ];

  var PANS = [
    { id: 'classic',    name: 'المقلاة الكلاسيكية', icon: '🍳', cost: 0,   body: '#3e4663', rim: '#7b89b0', handle: '#b86832', glow: '#ffd23f' },
    { id: 'stars',      name: 'مقلاة النجوم',       icon: '⭐', cost: 40,  body: '#2a3d9c', rim: '#ffd23f', handle: '#4b65d6', glow: '#fff080' },
    { id: 'strawberry', name: 'مقلاة الفراولة',     icon: '🍓', cost: 90,  body: '#ff476f', rim: '#ff9ebb', handle: '#3ddc84', glow: '#ff9ebb' },
    { id: 'dragon',     name: 'مقلاة التنين',       icon: '🐉', cost: 160, body: '#19a974', rim: '#ff7038', handle: '#ff9f1c', glow: '#ff9f1c' },
    { id: 'rainbow',    name: 'مقلاة قوس قزح',      icon: '🌈', cost: 250, body: '#7c4dff', rim: '#48e5ff', handle: '#ff5ea8', glow: '#66f7ff' },
    { id: 'golden',     name: 'المقلاة الذهبية',    icon: '👑', cost: 380, body: '#f5a623', rim: '#fff494', handle: '#e05a2b', glow: '#fff6a0' }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function nextRng(w) {
    w.rng = (w.rng + 0x6D2B79F5) >>> 0;
    var t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function orderById(num) {
    return ORDERS[clamp((num | 0) - 1, 0, ORDERS.length - 1)];
  }

  function stackTopY(w) {
    var visStack = Math.min(w.stack.length, 14);
    return PLATE_Y - visStack * STACK_STEP;
  }

  function makeSkyRings(w) {
    return [
      { id: 1, baseX: 430, x: 430, y: 215, r: 44, amp: 120, spd: 1.05, phase: 0.4, kind: 'syrup', cd: 0, flash: 0 },
      { id: 2, baseX: 850, x: 850, y: 245, r: 44, amp: 125, spd: -1.15, phase: 2.1, kind: 'butter', cd: 0, flash: 0 }
    ];
  }

  function spawnFallingPancake(w, opts) {
    opts = opts || {};
    var id = ++w.nextDropId;
    var kind = opts.kind;
    if (!kind) {
      var r = nextRng(w);
      if (id % 5 === 0 || r < 0.20) kind = 'maple';
      else if (id % 7 === 0 || r < 0.32) kind = 'berry';
      else kind = 'classic';
    }
    var laneW = lerp(520, 760, w.dda);
    var rawX = opts.x != null ? opts.x : (W * 0.5 + (nextRng(w) - 0.5) * laneW);
    // Keep drops comfortably reachable from previous drop!
    if (opts.x == null && w.lastDropX != null) {
      rawX = clamp(rawX, w.lastDropX - 360, w.lastDropX + 360);
    }
    var x = clamp(rawX, MIN_X + 35, MAX_X - 35);
    w.lastDropX = x;

    var p = {
      id: id,
      kind: kind,
      x: x,
      y: opts.y != null ? opts.y : -42,
      vx: opts.vx != null ? opts.vx : (nextRng(w) - 0.5) * 32,
      vy: opts.vy != null ? opts.vy : w.fallSpeed * (0.92 + nextRng(w) * 0.16),
      r: 46,
      rot: (nextRng(w) - 0.5) * 0.35,
      vrot: (nextRng(w) - 0.5) * 1.4,
      squashX: 1,
      squashY: 1,
      flipped: false,
      golden: kind === 'maple',
      fromStack: false,
      ringHit: {},
      trail: []
    };
    w.falling.push(p);
    return p;
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 2026) >>> 0;
    var mode = opts.mode === 'endless' ? 'endless' : 'order';
    var orderNum = clamp(opts.order != null ? (opts.order | 0) : 1, 1, ORDERS.length);
    var ord = orderById(orderNum);
    var dda = clamp(opts.dda != null ? opts.dda : 0.25, 0, 1);
    var panIdx = clamp(opts.pan != null ? (opts.pan | 0) : 0, 0, PANS.length - 1);
    var waitStart = opts.waitStart !== false;

    var plateHalfW = Math.round(lerp(136, 94, dda));
    var dropCadence = (mode === 'endless' ? 1.24 : ord.dropCadence) * lerp(1.10, 0.88, dda);
    var fallSpeed = (mode === 'endless' ? 248 : ord.fallSpeed) * lerp(0.84, 1.14, dda);
    var dur = mode === 'endless' ? 32 : ord.dur;

    var w = {
      seed: seed,
      rng: seed || 1,
      mode: mode,
      order: orderNum,
      orderName: mode === 'endless' ? 'برج الفطائر اللانهائي' : ord.name,
      orderReward: mode === 'endless' ? 0 : ord.reward,
      dda: dda,
      panIdx: panIdx,
      phase: waitStart ? 'ready' : 'play', // 'ready' | 'play' | 'celebrate' | 'over'
      phaseTimer: 0,
      waiting: waitStart,
      time: 0,
      timeLeft: dur,
      stageDur: dur,
      animTime: 0,
      score: 0,
      coins: 0,
      actions: 0,
      stacked: 0,
      targetStack: mode === 'endless' ? 0 : ord.targetStack,
      dropCadence: dropCadence,
      dropTimer: 0.35,
      fallSpeed: fallSpeed,
      breeze: (mode === 'endless' ? 24 : ord.breeze) * lerp(0.45, 1.12, dda),
      plateHalfW: plateHalfW,
      catchHalfW: plateHalfW + 34, // Forgiving sticky-syrup catch zone!
      syrupMult: 1,
      bestMult: 1,
      streak: 0,
      bestStreak: 0,
      flipsDone: 0,
      feverT: 0,
      magnetT: 0,
      nextDropId: 0,
      lastDropX: W * 0.5,
      camY: 0,
      over: false,
      won: false,
      bear: {
        x: W * 0.5,
        vx: 0,
        flipAnim: 0,
        flipCd: 0,
        cheerT: 0,
        blinkT: 2.2,
        sway: 0
      },
      toaster: {
        x: W * 0.5,
        popT: 0
      },
      stack: [],
      falling: [],
      skyRings: [],
      result: null
    };

    w.skyRings = makeSkyRings(w);

    // Put a cheerful hovering starter pancake right above Bear Chef on frame 1!
    spawnFallingPancake(w, { x: W * 0.5, y: 205, vx: 0, vy: 0, kind: 'classic' });

    return w;
  }

  function calcStars(w) {
    if (w.mode !== 'order') return Math.min(3, Math.floor(w.stacked / 5));
    if (w.stacked < w.targetStack) return 0;
    if (w.timeLeft >= 9 || w.bestMult >= 3 || w.score >= 2200) return 3;
    if (w.timeLeft >= 5 || w.bestMult >= 2 || w.score >= 1450) return 2;
    return 1;
  }

  function finishRound(w, won, evs) {
    if (w.over) return;
    w.over = true;
    w.won = !!won;
    w.phase = 'over';
    var stars = calcStars(w);
    var bonusCoins;
    if (w.mode === 'order' && won) {
      bonusCoins = w.orderReward + stars * 8;
    } else if (w.mode === 'endless') {
      bonusCoins = 10 + Math.min(80, w.stacked * 3);
    } else {
      bonusCoins = 8 + Math.min(20, w.stacked * 2);
    }
    w.coins += bonusCoins;
    w.result = {
      mode: w.mode,
      order: w.order,
      orderName: w.orderName,
      won: w.won,
      stars: stars,
      score: w.score,
      coins: w.coins,
      stacked: w.stacked,
      targetStack: w.targetStack,
      bestMult: w.bestMult,
      bestStreak: w.bestStreak,
      flipsDone: w.flipsDone,
      timeLeft: +w.timeLeft.toFixed(1),
      actions: w.actions
    };
    evs.push({ type: 'roundEnd', result: w.result });
  }

  function wakeIfReady(w, evs) {
    if (w.phase !== 'ready') return;
    w.phase = 'play';
    w.waiting = false;
    // Drop the hovering starter pancake smoothly toward Bear's plate!
    if (w.falling.length > 0 && w.falling[0].vy === 0) {
      w.falling[0].vy = w.fallSpeed * 0.9;
    }
    w.dropTimer = w.dropCadence * 0.72;
    evs.push({ type: 'roundStart', order: w.order, mode: w.mode });
  }

  function doTapFlip(w, evs) {
    if (w.bear.flipCd > 0 || w.phase === 'celebrate' || w.over) return false;
    wakeIfReady(w, evs);
    w.bear.flipAnim = 1.0;
    w.bear.flipCd = 0.28;
    w.flipsDone++;
    w.actions++;

    var topY = stackTopY(w);
    var boostedFalling = false;

    // 1. Volley-flip any falling pancake hovering above Bear's stack!
    for (var i = 0; i < w.falling.length; i++) {
      var p = w.falling[i];
      if (p.vy >= -40 && Math.abs(p.x - w.bear.x) <= w.catchHalfW + 34 && p.y >= topY - 195 && p.y <= topY + 26) {
        p.vy = -660;
        p.vx = clamp((w.skyRings[0].x - p.x) * 0.35, -140, 140);
        p.vrot = 11.5;
        p.flipped = true;
        p.golden = true;
        p.squashX = 0.74;
        p.squashY = 1.32;
        boostedFalling = true;
        w.syrupMult = Math.min(5, w.syrupMult + 1);
        if (w.syrupMult > w.bestMult) w.bestMult = w.syrupMult;
        var flipPts = 65 * w.syrupMult * (w.feverT > 0 ? 2 : 1);
        w.score += flipPts;
        if (w.syrupMult >= 3 && w.feverT <= 0) {
          w.feverT = FEVER_DURATION;
          evs.push({ type: 'fever', x: w.bear.x, y: topY - 60 });
        }
        evs.push({ type: 'flip', mode: 'volley', x: p.x, y: p.y, mult: w.syrupMult, pts: flipPts });
        break;
      }
    }

    // 2. Otherwise bounce-flip the top pancake of our stack skyward for Maple Syrup multipliers!
    if (!boostedFalling && w.stack.length > 0) {
      var alreadyBouncing = false;
      for (var k = 0; k < w.falling.length; k++) {
        if (w.falling[k].fromStack) { alreadyBouncing = true; break; }
      }
      if (!alreadyBouncing) {
        var topLayer = w.stack.pop();
        w.stacked = w.stack.length;
        var targetRing = Math.abs(w.skyRings[0].x - w.bear.x) < Math.abs(w.skyRings[1].x - w.bear.x) ? w.skyRings[0] : w.skyRings[1];
        var bp = {
          id: ++w.nextDropId,
          kind: topLayer.kind,
          x: w.bear.x,
          y: topY - 10,
          vx: clamp((targetRing.x - w.bear.x) * 0.48, -170, 170),
          vy: -710,
          r: 46,
          rot: 0,
          vrot: 13.0,
          squashX: 0.74,
          squashY: 1.32,
          flipped: true,
          golden: true,
          fromStack: true,
          ringHit: {},
          trail: []
        };
        w.falling.push(bp);
        w.syrupMult = Math.min(5, w.syrupMult + 1);
        if (w.syrupMult > w.bestMult) w.bestMult = w.syrupMult;
        var bPts = 75 * w.syrupMult * (w.feverT > 0 ? 2 : 1);
        w.score += bPts;
        if (w.syrupMult >= 3 && w.feverT <= 0) {
          w.feverT = FEVER_DURATION;
          evs.push({ type: 'fever', x: w.bear.x, y: topY - 60 });
        }
        evs.push({ type: 'flip', mode: 'stackBounce', x: w.bear.x, y: topY, mult: w.syrupMult, pts: bPts });
        return true;
      }
    }

    if (!boostedFalling) {
      evs.push({ type: 'flip', mode: 'hop', x: w.bear.x, y: topY, mult: w.syrupMult, pts: 0 });
    }
    return true;
  }

  function step(w, dt, input) {
    dt = clamp(dt || 0, 0, 0.05);
    input = input || {};
    var evs = [];
    if (w.over) return evs;

    w.animTime += dt;
    w.bear.flipAnim = Math.max(0, w.bear.flipAnim - dt * 4.2);
    w.bear.flipCd = Math.max(0, w.bear.flipCd - dt);
    w.bear.cheerT = Math.max(0, w.bear.cheerT - dt);
    w.bear.blinkT -= dt;
    if (w.bear.blinkT <= -0.12) w.bear.blinkT = 2.4 + nextRng(w) * 2.2;
    w.toaster.popT = Math.max(0, w.toaster.popT - dt);
    if (w.feverT > 0) w.feverT = Math.max(0, w.feverT - dt);
    if (w.magnetT > 0) w.magnetT = Math.max(0, w.magnetT - dt);

    // Update floating maple syrup & butter sky rings
    for (var ri = 0; ri < w.skyRings.length; ri++) {
      var ring = w.skyRings[ri];
      if (ring.cd > 0) ring.cd = Math.max(0, ring.cd - dt);
      if (ring.flash > 0) ring.flash = Math.max(0, ring.flash - dt * 3.0);
      ring.x = clamp(ring.baseX + Math.sin(w.animTime * ring.spd + ring.phase) * ring.amp, 210, W - 210);
    }

    // Celebrate beat after reaching 10-pancake towering stack!
    if (w.phase === 'celebrate') {
      w.phaseTimer -= dt;
      if (w.phaseTimer <= 0) {
        finishRound(w, true, evs);
      }
      return evs;
    }

    // Player movement: Mouse X OR Arrow/A-D keys
    var prevBearX = w.bear.x;
    var moveDir = input.moveDir | 0;
    var didMove = false;
    if (moveDir !== 0) {
      w.bear.x = clamp(w.bear.x + moveDir * BEAR_SPEED * dt, MIN_X, MAX_X);
      didMove = true;
    } else if (input.targetX != null) {
      var clampedTarget = clamp(input.targetX, MIN_X, MAX_X);
      var dx = clampedTarget - w.bear.x;
      if (Math.abs(dx) > 1.5) {
        var maxStep = 1280 * dt;
        w.bear.x += clamp(dx * 0.42, -maxStep, maxStep);
        if (input.mouseMoved) didMove = true;
      }
    }
    w.bear.vx = dt > 0 ? (w.bear.x - prevBearX) / dt : 0;
    w.bear.sway = lerp(w.bear.sway, clamp(-w.bear.vx * 0.018, -16, 16), Math.min(1, dt * 8));

    if (didMove) {
      wakeIfReady(w, evs);
      w.actions++;
    }

    // Tap-to-Flip (Click / Space / Up / W)
    if (input.flip) {
      doTapFlip(w, evs);
    }

    // Hovering starter pancake animation while waiting on frame 1!
    if (w.phase === 'ready') {
      if (w.falling.length > 0) {
        w.falling[0].y = 205 + Math.sin(w.animTime * 3.5) * 10;
        w.falling[0].rot = Math.sin(w.animTime * 2.2) * 0.08;
      }
      return evs;
    }

    // Active Play clock
    w.time += dt;
    w.timeLeft = Math.max(0, w.timeLeft - dt);

    // Spawn giant fluffy pancakes from the sky
    w.dropTimer -= dt;
    if (w.dropTimer <= 0 && w.falling.length < 5) {
      spawnFallingPancake(w);
      var cadence = w.mode === 'endless'
        ? Math.max(0.76, w.dropCadence - Math.min(0.35, w.stacked * 0.015))
        : w.dropCadence;
      w.dropTimer = cadence * (w.feverT > 0 ? 0.85 : 1.0);
    }

    // Step stack pancake landing squash animations
    for (var si = 0; si < w.stack.length; si++) {
      var sl = w.stack[si];
      sl.squashX = lerp(sl.squashX, 1, Math.min(1, dt * 11));
      sl.squashY = lerp(sl.squashY, 1, Math.min(1, dt * 11));
      sl.offsetX = lerp(sl.offsetX, 0, Math.min(1, dt * 3.5)); // sticky syrup self-centers gently!
    }

    // Step falling & bounce-flipped pancakes
    var topY = stackTopY(w);
    var feverMul = w.feverT > 0 ? 2 : 1;

    for (var i = w.falling.length - 1; i >= 0; i--) {
      var p = w.falling[i];
      p.squashX = lerp(p.squashX, 1, Math.min(1, dt * 10));
      p.squashY = lerp(p.squashY, 1, Math.min(1, dt * 10));

      if (p.flipped) {
        // Bounced / volleyed pancakes obey lively gravity arc & home softly back toward Bear's plate!
        p.vy += GRAV * dt;
        if (p.vy > 0) {
          var homeDx = w.bear.x - p.x;
          p.vx += clamp(homeDx * 2.4, -360, 360) * dt;
        }
      } else {
        // Gentle parachute descent with optional light breeze
        var targetVy = w.fallSpeed * (w.mode === 'endless' ? (1 + Math.min(0.4, w.stacked * 0.015)) : 1);
        p.vy = lerp(p.vy, targetVy, Math.min(1, dt * 4));
        if (w.breeze > 0 && p.y > 40) {
          p.vx += Math.sin(w.animTime * 1.6 + p.id) * w.breeze * dt;
        }
        // Berry magnet or gentle sticky-syrup guidance when close above plate!
        var magRange = w.magnetT > 0 ? 340 : 170;
        var magPull = w.magnetT > 0 ? 440 : lerp(210, 50, w.dda);
        var adx = w.bear.x - p.x;
        if (p.y > topY - 165 && Math.abs(adx) < magRange) {
          p.vx += clamp(adx * 2.2, -magPull, magPull) * dt;
        }
      }

      p.vx *= Math.pow(0.985, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;

      if (p.x < MIN_X) { p.x = MIN_X; p.vx = Math.abs(p.vx) * 0.65; }
      if (p.x > MAX_X) { p.x = MAX_X; p.vx = -Math.abs(p.vx) * 0.65; }

      if (p.flipped || p.golden) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 7) p.trail.shift();
      }

      // Check floating Golden Maple Syrup / Butter Sky Rings!
      for (var k = 0; k < w.skyRings.length; k++) {
        var rg = w.skyRings[k];
        if (!p.ringHit[rg.id] && rg.cd <= 0 && Math.hypot(p.x - rg.x, p.y - rg.y) < rg.r + p.r * 0.6) {
          p.ringHit[rg.id] = true;
          rg.cd = 0.75;
          rg.flash = 1.0;
          p.golden = true;
          w.syrupMult = Math.min(5, w.syrupMult + 1);
          if (w.syrupMult > w.bestMult) w.bestMult = w.syrupMult;
          var rPts = 110 * w.syrupMult * feverMul;
          w.score += rPts;
          w.coins += 2 * feverMul;
          if (w.syrupMult >= 3 && w.feverT <= 0) {
            w.feverT = FEVER_DURATION;
            evs.push({ type: 'fever', x: rg.x, y: rg.y });
          }
          evs.push({ type: 'ring', kind: rg.kind, x: rg.x, y: rg.y, mult: w.syrupMult, pts: rPts });
        }
      }

      // Auto-Catch Sticky-Syrup Landing on Bear's Stack!
      if (p.vy > 0 && p.y >= topY - 14 && p.y <= topY + 46) {
        var catchDist = Math.abs(p.x - w.bear.x);
        var effHalfW = w.catchHalfW * (w.feverT > 0 ? 1.18 : 1.0);
        if (catchDist <= effHalfW) {
          var sticky = catchDist > w.plateHalfW * 0.55;
          var layerOff = clamp((p.x - w.bear.x) * 0.32, -26, 26);
          w.stack.push({
            kind: p.kind,
            golden: p.golden,
            offsetX: layerOff,
            squashX: 1.32,
            squashY: 0.68
          });
          w.stacked = w.stack.length;
          w.bear.cheerT = 0.45;
          w.streak++;
          if (w.streak > w.bestStreak) w.bestStreak = w.streak;

          if (p.kind === 'maple') {
            w.syrupMult = Math.min(5, w.syrupMult + 1);
            if (w.syrupMult > w.bestMult) w.bestMult = w.syrupMult;
          }
          if (p.kind === 'berry') {
            w.magnetT = 5.0;
          }

          var basePts = p.golden ? 160 : (p.kind === 'berry' ? 130 : 100);
          var pts = Math.round(basePts * w.syrupMult * feverMul);
          w.score += pts;
          w.coins += (p.golden ? 3 : 1) * feverMul;
          w.falling.splice(i, 1);
          topY = stackTopY(w);

          evs.push({
            type: 'catch',
            x: w.bear.x,
            y: topY,
            kind: p.kind,
            golden: p.golden,
            sticky: sticky,
            fromStack: p.fromStack,
            stacked: w.stacked,
            targetStack: w.targetStack,
            mult: w.syrupMult,
            pts: pts
          });

          // Endless milestone: +10s every 5 pancakes!
          if (w.mode === 'endless' && !p.fromStack && w.stacked > 0 && w.stacked % 5 === 0) {
            w.timeLeft = Math.min(45, w.timeLeft + 10);
            evs.push({ type: 'bonusTime', x: w.bear.x, y: topY - 40, sec: 10, stacked: w.stacked });
          }

          // Check 10-pancake Stage Complete!
          if (w.mode === 'order' && w.stacked >= w.targetStack) {
            w.phase = 'celebrate';
            w.phaseTimer = 0.78;
            w.bear.cheerT = 1.4;
            w.score += Math.round(w.timeLeft * 25);
            evs.push({ type: 'towerComplete', x: w.bear.x, y: topY - 30, stacked: w.stacked, order: w.order });
            break;
          }
          continue;
        }
      }

      // Missed pancake -> Safety Toaster bounce (resets syrup streak, NEVER deletes stack!)
      if (p.y > COUNTER_Y + 34) {
        w.toaster.x = clamp(p.x, MIN_X, MAX_X);
        w.toaster.popT = 0.65;
        w.streak = 0;
        if (!p.fromStack) {
          w.syrupMult = Math.max(1, w.syrupMult - 1);
        }
        w.falling.splice(i, 1);
        evs.push({ type: 'miss', x: w.toaster.x, y: COUNTER_Y, mult: w.syrupMult });
      }
    }

    // Smooth camera lift as tower grows tall!
    var desiredCam = clamp(Math.max(0, w.stack.length - 5) * 14, 0, 120);
    w.camY = lerp(w.camY, desiredCam, Math.min(1, dt * 5));

    // Check timer expiry
    if (w.phase === 'play' && w.timeLeft <= 0) {
      finishRound(w, w.mode === 'endless' ? (w.stacked >= 5) : (w.stacked >= w.targetStack), evs);
    }

    return evs;
  }

  function defaultSave() {
    var stars = [];
    for (var i = 0; i < ORDERS.length; i++) stars.push(0);
    return {
      v: SAVE_VERSION,
      coins: 0,
      unlockedOrder: 1,
      currentOrder: 1,
      stars: stars,
      bestScore: 0,
      bestEndless: 0,
      bestStack: 0,
      pans: [0],
      pan: 0,
      ordersDone: 0,
      periodTs: 0
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || (raw.v !== SAVE_VERSION && raw.v !== 1)) return d;
    d.coins = Math.max(0, raw.coins | 0);
    d.unlockedOrder = clamp((raw.unlockedOrder | 0) || 1, 1, ORDERS.length);
    d.currentOrder = clamp((raw.currentOrder | 0) || 1, 1, d.unlockedOrder);
    d.bestScore = Math.max(0, raw.bestScore | 0);
    d.bestEndless = Math.max(0, raw.bestEndless | 0);
    d.bestStack = Math.max(0, raw.bestStack | 0);
    d.ordersDone = Math.max(0, raw.ordersDone | 0);
    d.periodTs = typeof raw.periodTs === 'number' && isFinite(raw.periodTs) ? raw.periodTs : 0;
    if (Array.isArray(raw.stars)) {
      for (var i = 0; i < ORDERS.length; i++) d.stars[i] = clamp(raw.stars[i] | 0, 0, 3);
    }
    if (Array.isArray(raw.pans)) {
      var seen = { 0: true };
      var out = [0];
      for (var j = 0; j < raw.pans.length; j++) {
        var id = raw.pans[j] | 0;
        if (id >= 0 && id < PANS.length && !seen[id]) { seen[id] = true; out.push(id); }
      }
      d.pans = out;
    }
    var pan = raw.pan | 0;
    d.pan = d.pans.indexOf(pan) !== -1 ? pan : 0;
    return d;
  }

  function buyItem(save, idx) {
    if (idx < 0 || idx >= PANS.length) return 'invalid';
    if (save.pans.indexOf(idx) !== -1) {
      save.pan = idx;
      return 'equip';
    }
    var cost = PANS[idx].cost;
    if (save.coins < cost) return 'poor';
    save.coins -= cost;
    save.pans.push(idx);
    save.pan = idx;
    return 'buy';
  }

  function applyResult(save, res) {
    if (!res) return save;
    save.coins += Math.max(0, res.coins | 0);
    if (res.score > save.bestScore) save.bestScore = res.score;
    if (res.stacked > save.bestStack) save.bestStack = res.stacked;
    if (res.mode === 'endless') {
      if (res.score > save.bestEndless) save.bestEndless = res.score;
    } else if (res.won) {
      var idx = clamp((res.order | 0) - 1, 0, ORDERS.length - 1);
      if (save.stars[idx] === 0) save.ordersDone++;
      if ((res.stars | 0) > save.stars[idx]) save.stars[idx] = res.stars | 0;
      if (res.order >= save.unlockedOrder && save.unlockedOrder < ORDERS.length) {
        save.unlockedOrder = res.order + 1;
      }
      save.currentOrder = Math.min(ORDERS.length, res.order + 1);
    }
    return save;
  }

  function publicState(w, screen) {
    return {
      screen: screen,
      phase: screen === 'play' || screen === 'pause' ? w.phase : screen,
      waiting: w.waiting,
      paused: screen === 'pause',
      mode: w.mode,
      order: w.order,
      time: +w.time.toFixed(3),
      timeLeft: +w.timeLeft.toFixed(2),
      score: w.score,
      coins: w.coins,
      actions: w.actions,
      stacked: w.stacked,
      targetStack: w.targetStack,
      syrupMult: w.syrupMult,
      bestMult: w.bestMult,
      streak: w.streak,
      flipsDone: w.flipsDone,
      fever: w.feverT > 0,
      feverT: +w.feverT.toFixed(2),
      bearX: Math.round(w.bear.x),
      plateHalfW: w.plateHalfW,
      falling: w.falling.length,
      won: w.won,
      over: w.over
    };
  }

  return {
    W: W, H: H, COUNTER_Y: COUNTER_Y, PLATE_Y: PLATE_Y, MIN_X: MIN_X, MAX_X: MAX_X,
    STACK_STEP: STACK_STEP, TARGET_STACK: TARGET_STACK, FEVER_DURATION: FEVER_DURATION,
    SAVE_VERSION: SAVE_VERSION, ORDERS: ORDERS, PANS: PANS,
    orderById: orderById,
    stackTopY: stackTopY,
    create: create,
    step: step,
    loadSave: loadSave,
    buyItem: buyItem,
    applyResult: applyResult,
    publicState: publicState
  };
});

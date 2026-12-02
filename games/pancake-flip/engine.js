/* Pancake Flip (فطائر السماء) — Pure deterministic simulation engine.
 * Zero DOM, zero Kit, zero randomness, zero browser storage. Runs identically in browser and Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PF = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var PAN_BASE_Y = 584;
  var GRAV = 1040;
  var MAX_LIVES = 3;
  var FEVER_STREAK = 3;
  var FEVER_DURATION = 10;
  var SAVE_VERSION = 1;

  var ORDERS = [
    { id: 1,  name: 'فطور الصباح',          goalAlt: 460,  reqSpins: 1, targetStack: 2, breeze: 0,  reward: 25 },
    { id: 2,  name: 'قطرات العسل',          goalAlt: 530,  reqSpins: 2, targetStack: 2, breeze: 0,  reward: 30 },
    { id: 3,  name: 'فراولة طائرة',         goalAlt: 600,  reqSpins: 2, targetStack: 2, breeze: 16, reward: 35 },
    { id: 4,  name: 'غيمة الكريمة',         goalAlt: 670,  reqSpins: 2, targetStack: 2, breeze: 22, reward: 40 },
    { id: 5,  name: 'زبدة ذهبية',           goalAlt: 740,  reqSpins: 3, targetStack: 3, breeze: 28, reward: 45 },
    { id: 6,  name: 'نسيم الشروق',          goalAlt: 800,  reqSpins: 3, targetStack: 3, breeze: 34, reward: 50 },
    { id: 7,  name: 'برج التوت',            goalAlt: 860,  reqSpins: 3, targetStack: 3, breeze: 40, reward: 55 },
    { id: 8,  name: 'مقهى الغيوم',          goalAlt: 920,  reqSpins: 4, targetStack: 3, breeze: 46, reward: 60 },
    { id: 9,  name: 'شهاب الفطائر',         goalAlt: 980,  reqSpins: 4, targetStack: 4, breeze: 52, reward: 65 },
    { id: 10, name: 'مطبخ القوس',           goalAlt: 1040, reqSpins: 4, targetStack: 4, breeze: 58, reward: 70 },
    { id: 11, name: 'نجوم الفطور',          goalAlt: 1100, reqSpins: 5, targetStack: 4, breeze: 64, reward: 80 },
    { id: 12, name: 'وليمة السماء الملكية', goalAlt: 1160, reqSpins: 5, targetStack: 4, breeze: 70, reward: 100 }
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

  // Deterministic mulberry32 PRNG
  function nextRng(w) {
    w.rng = (w.rng + 0x6D2B79F5) >>> 0;
    var t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function orderById(num) {
    var idx = clamp((num | 0) - 1, 0, ORDERS.length - 1);
    return ORDERS[idx];
  }

  function spawnSkyItems(w) {
    var items = [];
    var span = Math.max(260, w.goalAlt - 170);
    var count = clamp(Math.floor(span / 82) + 2, 5, 14);
    var kinds = ['honey', 'cream', 'berry', 'butter', 'honey', 'berry', 'cream'];
    for (var i = 0; i < count; i++) {
      var frac = (i + 0.5) / count;
      var alt = Math.round(160 + frac * (w.goalAlt - 235));
      var kind = kinds[i % kinds.length];
      if (i === 0) kind = 'honey';
      if (i === 1) kind = 'cream';
      if (i === count - 1 && w.goalAlt >= 580) kind = 'berry';
      var laneSpread = kind === 'cream' ? 190 : 260;
      var baseX = W * 0.5 + (nextRng(w) - 0.5) * 2 * laneSpread;
      // Keep early rings welcomingly near center
      if (i <= 1) baseX = W * 0.5 + (i === 0 ? -45 : 55);
      var moveAmp = (kind === 'cream' && w.goalAlt >= 650) ? (55 + nextRng(w) * 55) : (kind === 'honey' ? 28 : 18);
      items.push({
        id: i + 1,
        kind: kind,
        baseX: clamp(baseX, 240, W - 240),
        x: clamp(baseX, 240, W - 240),
        alt: alt,
        phase: nextRng(w) * Math.PI * 2,
        speed: 1.0 + nextRng(w) * 0.9,
        amp: moveAmp,
        r: kind === 'honey' ? 46 : (kind === 'cream' ? 62 : 38),
        cd: 0,
        bounceT: 0
      });
    }
    w.items = items;
  }

  function resetPancakeOnPan(w) {
    var p = w.pancake;
    p.state = 'ready';
    p.x = w.pan.x;
    p.alt = 0;
    p.vx = 0;
    p.vy = 0;
    p.rot = 0;
    p.vrot = 0;
    p.spinAccum = 0;
    p.airFlips = 0;
    p.charge = 0;
    p.chargeDir = 1;
    p.holdT = 0;
    p.squashX = 1.15;
    p.squashY = 0.86;
    p.buttered = false;
    p.airTuckUsed = false;
    p.cueSweetSent = false;
    p.cueCatchSent = false;
    p.serveT = 0;
    p.rescueT = 0;
    p.rescueStartX = w.pan.x;
    p.trail.length = 0;
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 2026) >>> 0;
    var mode = opts.mode === 'endless' ? 'endless' : 'order';
    var orderNum = clamp(opts.order != null ? (opts.order | 0) : 1, 1, ORDERS.length);
    var ord = orderById(orderNum);
    var dda = clamp(opts.dda != null ? opts.dda : 0.3, 0, 1);
    var panIdx = clamp(opts.pan != null ? (opts.pan | 0) : 0, 0, PANS.length - 1);

    var sweetW = lerp(0.28, 0.14, dda);
    var sweetMid = 0.74;
    var sweetLo = clamp(sweetMid - sweetW * 0.5, 0.45, 0.72);
    var sweetHi = clamp(sweetMid + sweetW * 0.5, 0.76, 0.94);

    var goalAlt = mode === 'endless' ? 500 : ord.goalAlt;
    var reqSpins = mode === 'endless' ? 1 : ord.reqSpins;
    var targetStack = mode === 'endless' ? 0 : ord.targetStack;
    var baseBreeze = mode === 'endless' ? 12 : ord.breeze;

    var w = {
      seed: seed,
      rng: seed || 1,
      mode: mode,
      order: orderNum,
      orderName: mode === 'endless' ? 'برج الفطائر اللانهائي' : ord.name,
      orderReward: mode === 'endless' ? 0 : ord.reward,
      demo: !!opts.demo,
      dda: dda,
      panIdx: panIdx,
      phase: 'play',
      time: 0,
      animTime: 0,
      score: 0,
      coins: 0,
      actions: 0,
      lives: MAX_LIVES,
      stacked: 0,
      targetStack: targetStack,
      goalAlt: goalAlt,
      reqSpins: reqSpins,
      breeze: baseBreeze * lerp(0.42, 1.12, dda),
      sweetLo: sweetLo,
      sweetHi: sweetHi,
      chargeSpeed: lerp(1.12, 1.62, dda),
      catchHalfW: lerp(136, 94, dda),
      panTrackSpeed: lerp(380, 170, dda),
      sweetStreak: 0,
      bestSweet: 0,
      chain: 0,
      bestChain: 0,
      chainGraceT: 0,
      feverT: 0,
      flipsDone: 0,
      peakAlt: 0,
      serveIdx: 0,
      camAlt: 0,
      over: false,
      won: false,
      prevHeld: false,
      demoWaitT: 0.45,
      demoTargetCharge: 0.74,
      pan: {
        x: W * 0.5,
        bend: 0,
        springV: 0,
        tilt: 0,
        cushion: false,
        sizzleT: 0
      },
      bear: {
        x: W * 0.5,
        baseX: W * 0.5,
        plateHalfW: lerp(164, 126, dda),
        cheerT: 0,
        nudgeT: 0,
        blinkT: 2.2
      },
      toaster: {
        x: W * 0.5,
        popT: 0
      },
      pancake: {
        state: 'ready',
        x: W * 0.5,
        alt: 0,
        vx: 0,
        vy: 0,
        r: 44,
        rot: 0,
        vrot: 0,
        spinAccum: 0,
        airFlips: 0,
        charge: 0,
        chargeDir: 1,
        holdT: 0,
        squashX: 1,
        squashY: 1,
        buttered: false,
        airTuckUsed: false,
        cueSweetSent: false,
        cueCatchSent: false,
        serveT: 0,
        rescueT: 0,
        rescueStartX: W * 0.5,
        trail: []
      },
      items: [],
      result: null
    };

    spawnSkyItems(w);
    return w;
  }

  function launchPancake(w, evs) {
    var p = w.pancake;
    var rawCharge = p.charge;
    var effCharge = Math.max(0.36, rawCharge);
    var isSweet = rawCharge >= w.sweetLo && rawCharge <= w.sweetHi;
    var feverOn = w.feverT > 0;
    var chainBonus = Math.min(260, w.chain * 75);
    var feverBonus = feverOn ? 105 : 0;
    var vy = lerp(610, 1020, effCharge) + (isSweet ? 145 : 0) + chainBonus + feverBonus;

    p.state = 'air';
    p.alt = 4;
    p.vy = vy;
    p.vx = (nextRng(w) - 0.5) * (w.breeze > 0 ? 74 : 36);
    p.vrot = lerp(7.6, 15.2, effCharge) * (isSweet ? 1.32 : 1.0);
    p.spinAccum = 0;
    p.airFlips = 0;
    p.airTuckUsed = false;
    p.cueCatchSent = false;
    p.squashX = 0.72;
    p.squashY = 1.34;
    p.trail.length = 0;

    w.pan.springV = -320;
    w.pan.bend = 0;
    w.pan.sizzleT = 0.35;
    w.flipsDone++;

    var mult = feverOn ? 2 : 1;
    var feverStarted = false;
    if (isSweet) {
      w.sweetStreak++;
      if (w.sweetStreak > w.bestSweet) w.bestSweet = w.sweetStreak;
      w.score += 35 * mult;
      w.coins += 1 * mult;
      if (w.sweetStreak >= FEVER_STREAK) {
        if (w.feverT <= 0) feverStarted = true;
        w.feverT = Math.min(12, w.feverT > 0 ? w.feverT + 3.5 : FEVER_DURATION);
      }
    } else {
      w.sweetStreak = 0;
    }

    evs.push({
      type: 'flip',
      sweet: isSweet,
      charge: effCharge,
      power: clamp(vy / 1320, 0.35, 1),
      streak: w.sweetStreak,
      fever: w.feverT > 0,
      x: p.x,
      alt: 0
    });
    if (feverStarted) {
      evs.push({ type: 'fever', x: p.x, alt: 40 });
    }
  }

  function finishRound(w, won, evs) {
    if (w.over) return;
    w.over = true;
    w.won = !!won;
    w.phase = 'over';
    var bonusCoins = 0;
    if (w.mode === 'order' && won) {
      bonusCoins = w.orderReward + w.lives * 5;
    } else if (w.mode === 'endless') {
      bonusCoins = Math.min(60, w.stacked * 4);
    } else {
      bonusCoins = Math.max(5, w.stacked * 6);
    }
    w.coins += bonusCoins;
    w.result = {
      mode: w.mode,
      order: w.order,
      orderName: w.orderName,
      won: w.won,
      score: w.score,
      coins: w.coins,
      stacked: w.stacked,
      targetStack: w.targetStack,
      bestChain: w.bestChain,
      bestSweet: w.bestSweet,
      peakAlt: Math.round(w.peakAlt),
      livesLeft: w.lives,
      actions: w.actions
    };
    evs.push({ type: 'roundEnd', result: w.result });
  }

  function stepDemoInput(w, dt) {
    var p = w.pancake;
    if (p.state === 'ready') {
      w.demoWaitT -= dt;
      if (w.demoWaitT <= 0) {
        w.demoTargetCharge = lerp(w.sweetLo + 0.04, w.sweetHi - 0.04, nextRng(w));
        return { held: true, press: true, release: false };
      }
      return { held: false, press: false, release: false };
    }
    if (p.state === 'charging') {
      if (p.charge >= w.demoTargetCharge) {
        w.demoWaitT = 0.38;
        return { held: false, press: false, release: true };
      }
      return { held: true, press: false, release: false };
    }
    if (p.state === 'air' && p.vy < 0 && p.alt < 190) {
      return { held: true, press: false, release: false };
    }
    return { held: false, press: false, release: false };
  }

  function step(w, dt, input) {
    dt = clamp(dt || 0, 0, 0.05);
    input = input || {};
    var evs = [];
    if (w.over) return evs;

    w.animTime += dt;
    if (!w.demo) w.time += dt;

    // Fever countdown
    if (w.feverT > 0) {
      w.feverT = Math.max(0, w.feverT - dt);
    }

    // Bear gentle sway & blink
    var bearAmp = w.goalAlt >= 680 ? 88 : (w.goalAlt >= 520 ? 45 : 18);
    w.bear.x = w.bear.baseX + Math.sin(w.animTime * 0.95) * bearAmp;
    w.bear.cheerT = Math.max(0, w.bear.cheerT - dt);
    w.bear.nudgeT = Math.max(0, w.bear.nudgeT - dt);
    w.bear.blinkT -= dt;
    if (w.bear.blinkT <= -0.12) w.bear.blinkT = 2.4 + nextRng(w) * 2.2;

    // Toaster pop timer
    w.toaster.popT = Math.max(0, w.toaster.popT - dt);

    // Pan spring physics
    w.pan.sizzleT = Math.max(0, w.pan.sizzleT - dt);
    var p = w.pancake;
    if (p.state !== 'charging') {
      w.pan.springV += (-w.pan.bend * 140 - w.pan.springV * 12) * dt;
      w.pan.bend += w.pan.springV * dt;
      if (Math.abs(w.pan.bend) < 0.2 && Math.abs(w.pan.springV) < 1) {
        w.pan.bend = 0;
        w.pan.springV = 0;
      }
    }

    // Squash & stretch recovery
    p.squashX = lerp(p.squashX, 1, Math.min(1, dt * 11));
    p.squashY = lerp(p.squashY, 1, Math.min(1, dt * 11));

    // Update sky pickups
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.cd > 0) it.cd = Math.max(0, it.cd - dt);
      if (it.bounceT > 0) it.bounceT = Math.max(0, it.bounceT - dt);
      it.x = clamp(it.baseX + Math.sin(w.animTime * it.speed + it.phase) * it.amp, 175, W - 175);
    }

    // Resolve input (human vs attract demo)
    var held, pressEdge, releaseEdge;
    if (w.demo) {
      var di = stepDemoInput(w, dt);
      held = di.held;
      pressEdge = di.press;
      releaseEdge = di.release;
    } else {
      held = !!input.held;
      pressEdge = (held && !w.prevHeld) || !!input.press;
      releaseEdge = (!held && w.prevHeld) || !!input.release;
      if (pressEdge) w.actions++;
    }
    w.prevHeld = held;

    // State machine
    if (p.state === 'served') {
      p.serveT -= dt;
      p.x = w.bear.x;
      p.alt = w.goalAlt + Math.max(0, w.stacked - 1) * 14;
      if (p.serveT <= 0) {
        if (w.demo) {
          w.stacked = w.stacked % 3;
          w.serveIdx++;
          spawnSkyItems(w);
          resetPancakeOnPan(w);
        } else if (w.mode === 'order' && w.stacked >= w.targetStack) {
          finishRound(w, true, evs);
          return evs;
        } else {
          // Next pancake in Order or Endless Sky-Stack!
          w.serveIdx++;
          if (w.mode === 'endless') {
            w.goalAlt = Math.min(1240, 500 + w.stacked * 60);
            w.reqSpins = Math.min(6, 1 + Math.floor(w.stacked / 2));
            w.breeze = Math.min(72, (12 + w.stacked * 6) * lerp(0.45, 1.1, w.dda));
          }
          spawnSkyItems(w);
          resetPancakeOnPan(w);
          evs.push({ type: 'nextPancake', stacked: w.stacked, goalAlt: w.goalAlt, reqSpins: w.reqSpins });
        }
      }
      w.camAlt = lerp(w.camAlt, clamp(p.alt - 250, 0, Math.max(0, w.goalAlt - 180)), Math.min(1, dt * 6));
      return evs;
    }

    if (p.state === 'rescue') {
      p.rescueT -= dt;
      var prog = 1 - clamp(p.rescueT / 0.72, 0, 1);
      p.x = lerp(p.rescueStartX, W * 0.5, prog);
      w.pan.x = lerp(w.pan.x, W * 0.5, Math.min(1, dt * 8));
      p.alt = Math.sin(prog * Math.PI) * 210;
      p.rot = prog * Math.PI * 2;
      if (p.rescueT <= 0) {
        w.pan.x = W * 0.5;
        resetPancakeOnPan(w);
        evs.push({ type: 'rescued', x: w.pan.x });
      }
      w.camAlt = lerp(w.camAlt, 0, Math.min(1, dt * 7));
      return evs;
    }

    if (p.state === 'ready') {
      w.pan.cushion = false;
      w.pan.x = lerp(w.pan.x, W * 0.5, Math.min(1, dt * 4));
      p.x = w.pan.x;
      p.alt = 0;
      if (w.chainGraceT > 0) {
        w.chainGraceT -= dt;
        if (w.chainGraceT <= 0) w.chain = 0;
      }
      if (pressEdge || held) {
        p.state = 'charging';
        p.charge = 0.08;
        p.chargeDir = 1;
        p.holdT = 0;
        p.cueSweetSent = false;
        evs.push({ type: 'chargeStart', x: p.x });
        if (!held && releaseEdge) {
          // Instant single-frame press+release tap still launches!
          p.charge = 0.44;
          launchPancake(w, evs);
        }
      }
      w.camAlt = lerp(w.camAlt, 0, Math.min(1, dt * 7));
      return evs;
    }

    if (p.state === 'charging') {
      w.pan.cushion = false;
      p.holdT += dt;
      p.charge += p.chargeDir * w.chargeSpeed * dt;
      if (p.charge >= 1) { p.charge = 1; p.chargeDir = -1; }
      else if (p.charge <= 0.12) { p.charge = 0.12; p.chargeDir = 1; }

      w.pan.bend = p.charge * 36;
      p.x = w.pan.x;
      p.alt = 0;
      p.squashX = 1 + p.charge * 0.22;
      p.squashY = 1 - p.charge * 0.20;

      if (!p.cueSweetSent && p.charge >= w.sweetLo && p.charge <= w.sweetHi) {
        p.cueSweetSent = true;
        evs.push({ type: 'sweetCue' });
      }
      if (p.charge < w.sweetLo - 0.05 || p.charge > w.sweetHi + 0.05) {
        p.cueSweetSent = false;
      }

      if (!held || releaseEdge) {
        launchPancake(w, evs);
      }
      w.camAlt = lerp(w.camAlt, 0, Math.min(1, dt * 8));
      return evs;
    }

    // State: 'air'
    if (p.state === 'air') {
      // Mid-air input: tuck when rising/high, pan cushion when descending near pan!
      if (p.vy < 0 && p.alt < 250) {
        if (!p.cueCatchSent) {
          p.cueCatchSent = true;
          evs.push({ type: 'catchCue' });
        }
        w.pan.cushion = held;
      } else {
        w.pan.cushion = false;
        if (pressEdge && !p.airTuckUsed) {
          p.airTuckUsed = true;
          p.vrot += 5.8;
          p.vy += 125;
          // Gentle homing nudge toward Bear Chef or center
          var aimDx = clamp(w.bear.x - p.x, -260, 260);
          p.vx += aimDx * 0.55;
          p.squashX = 0.80;
          p.squashY = 1.26;
          evs.push({ type: 'tuck', x: p.x, alt: p.alt });
        }
      }

      // Apply gravity & gentle sky breeze
      p.vy -= GRAV * dt;
      if (p.alt > 160 && w.breeze > 0) {
        var wind = Math.sin(w.animTime * 1.45 + w.serveIdx * 1.3) * w.breeze;
        p.vx += wind * dt;
      }
      p.vx *= Math.pow(0.992, dt * 60);
      p.x += p.vx * dt;
      p.alt += p.vy * dt;
      if (p.alt > w.peakAlt) w.peakAlt = p.alt;

      // Soft horizontal boundaries
      if (p.x < 145) { p.x = 145; p.vx = Math.abs(p.vx) * 0.72 + 40; }
      if (p.x > W - 145) { p.x = W - 145; p.vx = -Math.abs(p.vx) * 0.72 - 40; }

      // Spin accumulation
      var dRot = p.vrot * dt;
      p.rot += dRot;
      p.spinAccum += Math.abs(dRot);
      var newFlips = Math.floor(p.spinAccum / (Math.PI * 2));
      if (newFlips > p.airFlips) {
        p.airFlips = newFlips;
        evs.push({ type: 'spin', flips: p.airFlips, x: p.x, alt: p.alt });
      }

      // Motion trail (bounded fixed size <= 8)
      if (Math.abs(p.vy) > 220) {
        p.trail.push({ x: p.x, alt: p.alt });
        if (p.trail.length > 8) p.trail.shift();
      } else if (p.trail.length) {
        p.trail.shift();
      }

      // Pan magnet tracking
      var feverMul = w.feverT > 0 ? 1.45 : 1.0;
      var trackSpeed = (w.pan.cushion ? 680 : w.panTrackSpeed) * feverMul;
      var panTargetX = clamp(p.x, 190, W - 190);
      var diffX = panTargetX - w.pan.x;
      var maxStep = trackSpeed * dt;
      w.pan.x += clamp(diffX, -maxStep, maxStep);
      w.pan.tilt = clamp(diffX * 0.0018, -0.22, 0.22);

      // Sky pickup collisions
      var mult = w.feverT > 0 ? 2 : 1;
      for (var k = 0; k < w.items.length; k++) {
        var item = w.items[k];
        if (item.cd > 0) continue;
        var dx = p.x - item.x;
        var dy = p.alt - item.alt;
        if (item.kind === 'cream') {
          if (p.vy < 180 && Math.abs(dx) < item.r + p.r * 0.72 && Math.abs(dy) < 38) {
            item.cd = 0.45;
            item.bounceT = 0.35;
            p.vy = Math.max(870, Math.abs(p.vy) * 1.12);
            p.vrot = Math.max(p.vrot + 4.2, 11.5);
            p.vx = lerp(p.vx, clamp((w.bear.x - p.x) * 0.55, -160, 160), 0.45);
            p.squashX = 1.3; p.squashY = 0.72;
            w.score += 45 * mult;
            w.coins += 1 * mult;
            evs.push({ type: 'cream', x: item.x, alt: item.alt, pts: 45 * mult });
          }
        } else {
          var hitR = item.r + p.r * 0.85;
          if (dx * dx + dy * dy <= hitR * hitR) {
            item.cd = 2.6;
            if (item.kind === 'honey') {
              w.score += 50 * mult;
              w.coins += 2 * mult;
              evs.push({ type: 'honey', x: item.x, alt: item.alt, pts: 50 * mult, coins: 2 * mult });
            } else if (item.kind === 'berry') {
              p.vy = Math.max(p.vy + 370, 860);
              p.vx = lerp(p.vx, clamp((w.bear.x - p.x) * 0.6, -170, 170), 0.5);
              p.squashX = 0.76; p.squashY = 1.28;
              w.score += 60 * mult;
              w.coins += 2 * mult;
              evs.push({ type: 'berry', x: item.x, alt: item.alt, pts: 60 * mult, coins: 2 * mult });
            } else if (item.kind === 'butter') {
              p.buttered = true;
              p.vrot = Math.max(p.vrot * 1.35, 14.5);
              w.score += 40 * mult;
              w.coins += 1 * mult;
              evs.push({ type: 'butter', x: item.x, alt: item.alt, pts: 40 * mult, coins: 1 * mult });
            }
          }
        }
      }

      // Giant Bear Chef Royal Serving Plate check!
      var nearPlateX = Math.abs(p.x - w.bear.x) <= w.bear.plateHalfW + p.r * 0.5;
      var nearPlateY = p.alt >= w.goalAlt - 44 && p.alt <= w.goalAlt + 110;
      if (nearPlateX && nearPlateY) {
        if (p.airFlips >= w.reqSpins) {
          p.state = 'served';
          p.serveT = 0.75;
          p.x = w.bear.x;
          p.alt = w.goalAlt + w.stacked * 14;
          p.vx = 0; p.vy = 0; p.rot = 0; p.vrot = 0;
          p.squashX = 1.32; p.squashY = 0.72;
          w.stacked++;
          w.bear.cheerT = 1.2;
          var servePts = (250 + p.airFlips * 30 + w.chain * 25) * mult;
          var serveCoins = (10 + Math.min(8, p.airFlips * 2)) * mult;
          w.score += servePts;
          w.coins += serveCoins;
          evs.push({
            type: 'serve',
            stacked: w.stacked,
            targetStack: w.targetStack,
            pts: servePts,
            coins: serveCoins,
            flips: p.airFlips,
            x: w.bear.x,
            alt: w.goalAlt,
            orderComplete: w.mode === 'order' && w.stacked >= w.targetStack
          });
        } else if (p.vy < 140 && w.bear.nudgeT <= 0) {
          // Friendly Bear Chef spin-nudge if pancake reached the plate 1 spin short!
          w.bear.nudgeT = 0.5;
          p.vy = 480;
          p.vrot = Math.max(p.vrot + 7.5, 13.5);
          evs.push({ type: 'bearNudge', x: w.bear.x, alt: w.goalAlt });
        }
      }

      // Landing check at pan level (alt <= 0)
      if (p.state === 'air' && p.alt <= 0 && p.vy < 0) {
        var catchR = w.catchHalfW * (w.feverT > 0 ? 1.35 : 1.0) * (w.pan.cushion ? 1.25 : 1.0) * (p.buttered ? 1.15 : 1.0);
        var missDist = Math.abs(p.x - w.pan.x);
        if (missDist <= catchR || w.demo) {
          // Clean catch!
          p.alt = 0;
          p.x = clamp(p.x, w.pan.x - 42, w.pan.x + 42);
          p.vx = 0;
          p.vy = 0;
          p.rot = 0;
          p.vrot = 0;
          p.spinAccum = 0;
          p.airFlips = 0;
          p.buttered = false;
          p.airTuckUsed = false;
          p.squashX = 1.34;
          p.squashY = 0.68;
          w.pan.springV = 250;
          w.chain++;
          if (w.chain > w.bestChain) w.bestChain = w.chain;
          w.chainGraceT = 2.4;
          w.score += 30 * mult;
          evs.push({ type: 'catch', chain: w.chain, cushion: w.pan.cushion, x: p.x });
          if (held && !w.demo) {
            p.state = 'charging';
            p.charge = 0.22;
            p.chargeDir = 1;
            p.holdT = 0;
            p.cueSweetSent = false;
          } else {
            p.state = 'ready';
          }
        } else {
          // Missed pan -> Safety Toaster Rescue!
          w.lives = Math.max(0, w.lives - 1);
          w.chain = 0;
          w.sweetStreak = 0;
          w.feverT = 0;
          w.toaster.x = clamp(p.x, 190, W - 190);
          w.toaster.popT = 0.85;
          evs.push({ type: 'miss', lives: w.lives, x: w.toaster.x });
          if (w.lives <= 0) {
            p.alt = 0;
            p.vy = 0;
            finishRound(w, false, evs);
            return evs;
          } else {
            p.state = 'rescue';
            p.rescueT = 0.72;
            p.rescueStartX = w.toaster.x;
            p.alt = 10;
            p.vx = 0;
            p.vy = 0;
          }
        }
      }

      // Smooth vertical camera following pancake
      var desiredCam = clamp(p.alt - 260, 0, Math.max(0, w.goalAlt - 170));
      w.camAlt = lerp(w.camAlt, desiredCam, Math.min(1, dt * 6.5));
    }

    return evs;
  }

  function defaultSave() {
    return {
      v: SAVE_VERSION,
      coins: 0,
      unlockedOrder: 1,
      currentOrder: 1,
      bestScore: 0,
      bestEndless: 0,
      bestStack: 0,
      pans: [0],
      pan: 0,
      ordersDone: 0
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return d;
    d.coins = Math.max(0, raw.coins | 0);
    d.unlockedOrder = clamp(raw.unlockedOrder | 0, 1, ORDERS.length);
    d.currentOrder = clamp(raw.currentOrder | 0, 1, d.unlockedOrder);
    d.bestScore = Math.max(0, raw.bestScore | 0);
    d.bestEndless = Math.max(0, raw.bestEndless | 0);
    d.bestStack = Math.max(0, raw.bestStack | 0);
    d.ordersDone = Math.max(0, raw.ordersDone | 0);
    if (Array.isArray(raw.pans)) {
      var seen = { 0: true };
      var out = [0];
      for (var i = 0; i < raw.pans.length; i++) {
        var id = raw.pans[i] | 0;
        if (id >= 0 && id < PANS.length && !seen[id]) {
          seen[id] = true;
          out.push(id);
        }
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
    save.coins += Math.max(0, res.coins | 0);
    if (res.score > save.bestScore) save.bestScore = res.score;
    if (res.mode === 'endless') {
      if (res.score > save.bestEndless) save.bestEndless = res.score;
      if (res.stacked > save.bestStack) save.bestStack = res.stacked;
    } else if (res.won) {
      save.ordersDone++;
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
      paused: screen === 'pause',
      mode: w.mode,
      order: w.order,
      time: +w.time.toFixed(3),
      score: w.score,
      actions: w.actions,
      coins: w.coins,
      lives: w.lives,
      stacked: w.stacked,
      targetStack: w.targetStack,
      sweetStreak: w.sweetStreak,
      fever: w.feverT > 0,
      feverT: +w.feverT.toFixed(2),
      chain: w.chain,
      pancakeState: w.pancake.state,
      pancakeAlt: Math.round(w.pancake.alt),
      airFlips: w.pancake.airFlips,
      reqSpins: w.reqSpins,
      goalAlt: w.goalAlt,
      won: w.won,
      over: w.over
    };
  }

  return {
    W: W, H: H, PAN_BASE_Y: PAN_BASE_Y, GRAV: GRAV,
    MAX_LIVES: MAX_LIVES, FEVER_STREAK: FEVER_STREAK, FEVER_DURATION: FEVER_DURATION,
    SAVE_VERSION: SAVE_VERSION,
    ORDERS: ORDERS, PANS: PANS,
    orderById: orderById,
    create: create,
    step: step,
    loadSave: loadSave,
    buyItem: buyItem,
    applyResult: applyResult,
    publicState: publicState
  };
});

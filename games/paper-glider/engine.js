/* Paper Glider (طائرة الفصل) — Pure deterministic aerodynamic flight simulation engine.
 * Zero DOM, zero Kit, zero Math.random, zero storage/network. Runs identically in browser and Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PG = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var CEIL_Y = 58, FLOOR_Y = 636;
  var START_X = 200, LAUNCH_Y = 392;
  var PX_PER_M = 28;
  var SAVE_VERSION = 1;
  var MAX_UPGRADE_TIER = 5;

  var ZONES = [
    { id: 'classroom', name: 'الفصل المشمس', icon: '🏫', startM: 0, accent: '#ffd23f' },
    { id: 'hallway', name: 'الممر السريع', icon: '🚪', startM: 180, accent: '#45d4ff' },
    { id: 'gym', name: 'صالة الرياضة', icon: '🏀', startM: 380, accent: '#ff7849' },
    { id: 'playground', name: 'ساحة الفسحة', icon: '🪁', startM: 620, accent: '#3ddc84' }
  ];

  var UPGRADES = [
    { id: 'launch', name: 'المطاط القوي', desc: 'انطلاقة أسرع عند الإطلاق', icon: '🏹', costs: [20, 45, 80, 130, 200] },
    { id: 'wings', name: 'الأجنحة الانسيابية', desc: 'تحليق أطول وهبوط أبطأ', icon: '🪽', costs: [20, 45, 80, 130, 200] },
    { id: 'boost', name: 'شحنة التيربو', desc: 'وقود أكبر لنفاث الورق', icon: '🚀', costs: [25, 55, 95, 145, 220] }
  ];

  var SKINS = [
    { id: 'white', name: 'السهم الأبيض', icon: '✈️', cost: 0, main: '#ffffff', fold: '#dbe8ff', wing: '#eef5ff', trim: '#ff4f6d', trail: '#ffffff' },
    { id: 'notebook', name: 'صقر الدفتر', icon: '📓', cost: 30, main: '#fff7c2', fold: '#ffd866', wing: '#ffef99', trim: '#1fa2ff', trail: '#ffe066' },
    { id: 'origami', name: 'طائرة الأوريغامي', icon: '🦢', cost: 65, main: '#ff6f61', fold: '#d9483b', wing: '#ff968a', trim: '#ffd23f', trail: '#ff8a7a' },
    { id: 'stars', name: 'طائرة النجوم', icon: '🌟', cost: 110, main: '#3d47a8', fold: '#252c75', wing: '#5b68d6', trim: '#ffd23f', trail: '#ffe14f' },
    { id: 'shuttle', name: 'مكوك الفضاء', icon: '🛸', cost: 170, main: '#f4f7fc', fold: '#c7d4e8', wing: '#ff7a29', trim: '#29b6f6', trail: '#5ce1ff' },
    { id: 'dragon', name: 'التنين الورقي', icon: '🐉', cost: 250, main: '#2ecc71', fold: '#1e9c53', wing: '#58e392', trim: '#ffd23f', trail: '#7dff9e' }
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

  function zoneIndexForDist(distM) {
    for (var i = ZONES.length - 1; i >= 0; i--) {
      if (distM >= ZONES[i].startM) return i;
    }
    return 0;
  }

  function normUpgrades(u) {
    u = u || {};
    return {
      launch: clamp((u.launch | 0), 0, MAX_UPGRADE_TIER),
      wings: clamp((u.wings | 0), 0, MAX_UPGRADE_TIER),
      boost: clamp((u.boost | 0), 0, MAX_UPGRADE_TIER)
    };
  }

  function spawnCoinArc(w, startX, baseY, count, curveY) {
    for (var i = 0; i < count; i++) {
      var t = count > 1 ? i / (count - 1) : 0.5;
      var arc = Math.sin(t * Math.PI) * curveY;
      w.items.push({
        id: ++w.nextId,
        type: 'coin',
        x: startX + i * 44,
        y: clamp(baseY - arc, CEIL_Y + 54, FLOOR_Y - 76),
        r: 18,
        got: false,
        phase: nextRng(w) * Math.PI * 2
      });
    }
  }

  function spawnChunk(w) {
    var x = w.spawnX;
    var distM = Math.max(0, (x - START_X) / PX_PER_M);
    var zi = zoneIndexForDist(distM);
    var dda = w.dda;
    var gap = lerp(390, 320, dda) + nextRng(w) * 110;
    w.chunkCount++;

    // Guaranteed welcoming early geometry so first 8 seconds teach swooping + boost naturally
    if (w.chunkCount === 1) {
      spawnCoinArc(w, x + 20, 330, 4, 50);
      w.items.push({
        id: ++w.nextId,
        type: 'hoop',
        x: x + 235,
        y: 285,
        r: lerp(64, 50, dda),
        got: false,
        cued: false,
        phase: 0
      });
      w.spawnX = x + 420;
      return;
    }

    if (w.chunkCount === 2) {
      w.items.push({
        id: ++w.nextId,
        type: 'fan',
        x: x + 130,
        y: FLOOR_Y,
        w: 96,
        h: 410,
        zone: zi,
        phase: 0
      });
      spawnCoinArc(w, x + 170, 290, 4, 65);
      w.spawnX = x + 410;
      return;
    }

    var roll = nextRng(w);
    // 1. Always keep generous updrafts, star hoops, and bumpers so flight stays exhilarating
    if (roll < 0.30) {
      // Rising air vent / desk fan + trailing coin arc
      var fanW = lerp(104, 86, dda);
      var fanH = lerp(420, 360, dda);
      w.items.push({
        id: ++w.nextId,
        type: 'fan',
        x: x + 70,
        y: FLOOR_Y,
        w: fanW,
        h: fanH,
        zone: zi,
        phase: nextRng(w) * Math.PI * 2
      });
      spawnCoinArc(w, x + 115, 210 + nextRng(w) * 150, 4, 52);
    } else if (roll < 0.62) {
      // Golden Star Hoop + coins leading into it
      var hy = 165 + nextRng(w) * 285;
      var hr = lerp(64, 48, dda);
      w.items.push({
        id: ++w.nextId,
        type: 'hoop',
        x: x + 120,
        y: hy,
        r: hr,
        got: false,
        cued: false,
        phase: nextRng(w) * Math.PI * 2
      });
      spawnCoinArc(w, x - 15, hy + 18, 3, 28);
    } else if (roll < 0.80) {
      // Bouncy school rubber eraser (classroom/hallway) or trampoline mat (gym/playground)
      var isTramp = zi >= 2;
      w.items.push({
        id: ++w.nextId,
        type: 'bumper',
        style: isTramp ? 'trampoline' : 'eraser',
        x: x + 100,
        y: FLOOR_Y - (isTramp ? 26 : 32),
        w: isTramp ? 116 : 94,
        h: isTramp ? 28 : 34,
        squash: 0,
        cd: 0
      });
      spawnCoinArc(w, x + 150, 340, 4, 95);
    } else {
      // High tailwind stream (especially Playground & Hallway) or floating balloons
      if (zi === 1 || zi === 3) {
        w.items.push({
          id: ++w.nextId,
          type: 'tailwind',
          x: x + 110,
          y: 165 + nextRng(w) * 235,
          w: 195,
          h: 82,
          phase: nextRng(w) * Math.PI * 2
        });
        spawnCoinArc(w, x + 45, 280, 4, 30);
      } else {
        w.items.push({
          id: ++w.nextId,
          type: 'balloon',
          x: x + 120,
          baseY: 205 + nextRng(w) * 225,
          y: 260,
          r: 30,
          colorIdx: (w.chunkCount + zi) % 4,
          got: false,
          phase: nextRng(w) * Math.PI * 2
        });
        spawnCoinArc(w, x + 165, 250, 3, 45);
      }
    }

    // 2. Soft zone-themed hazards (never overlapping the exact center of a hoop/fan, scaled by DDA)
    var hazChance = lerp(0.28, 0.56, dda) + zi * 0.05;
    if (w.chunkCount >= 3 && nextRng(w) < hazChance) {
      var hx = x + gap * 0.62;
      if (zi === 0) {
        // Classroom tall book stack on a desk
        var bh = 88 + Math.floor(nextRng(w) * 3) * 26;
        w.hazards.push({
          id: ++w.nextId,
          kind: 'books',
          x: hx,
          y: FLOOR_Y - bh * 0.5,
          w: 66,
          h: bh,
          hit: false,
          phase: nextRng(w) * Math.PI * 2
        });
      } else if (zi === 1) {
        // Hallway dangling paperclip chain from ceiling
        var ch = 125 + nextRng(w) * 95;
        w.hazards.push({
          id: ++w.nextId,
          kind: 'clips',
          x: hx,
          y: CEIL_Y + ch * 0.5,
          w: 34,
          h: ch,
          hit: false,
          phase: nextRng(w) * Math.PI * 2
        });
      } else if (zi === 2) {
        // Gym bouncing basketball!
        w.hazards.push({
          id: ++w.nextId,
          kind: 'ball',
          x: hx,
          baseY: FLOOR_Y - 36,
          y: FLOOR_Y - 140,
          r: 28,
          amp: 165 + nextRng(w) * 115,
          freq: 2.3 + nextRng(w) * 0.8,
          hit: false,
          phase: nextRng(w) * Math.PI * 2
        });
      } else {
        // Playground bobbing diamond kite
        w.hazards.push({
          id: ++w.nextId,
          kind: 'kite',
          x: hx,
          baseY: 165 + nextRng(w) * 225,
          y: 240,
          r: 30,
          amp: 48,
          freq: 1.9 + nextRng(w) * 0.7,
          hit: false,
          phase: nextRng(w) * Math.PI * 2
        });
      }
    }

    w.spawnX = x + gap;
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 2026) >>> 0;
    var dda = clamp(opts.dda != null ? opts.dda : 0.30, 0, 1);
    var upg = normUpgrades(opts.upgrades);
    var skin = clamp((opts.skin | 0), 0, SKINS.length - 1);
    var launchSpeed = 435 + upg.launch * 54;
    var maxFuel = 100 + upg.boost * 24;

    var w = {
      seed: seed,
      rng: seed || 1,
      demo: !!opts.demo,
      dda: dda,
      upgrades: upg,
      skin: skin,
      phase: 'fly', // 'fly' | 'landing' | 'over'
      over: false,
      time: 0,
      animTime: 0,
      launchT: 0.28,
      actions: 0,
      prevInput: { up: false, dive: false, boost: false },
      holdTick: 0,
      distance: 0,
      score: 0,
      zone: 0,
      bestZone: 0,
      coinsRun: 0,
      hoops: 0,
      combo: 0,
      bestCombo: 0,
      maxAlt: 0,
      maxSpeed: launchSpeed,
      skims: 0,
      camX: 0,
      spawnX: START_X + 360,
      chunkCount: 0,
      nextId: 0,
      updraftSfxCd: 0,
      tailwindSfxCd: 0,
      boostSfxCd: 0,
      plane: {
        x: START_X - 72,
        y: LAUNCH_Y,
        vx: launchSpeed * Math.cos(-0.14),
        vy: launchSpeed * Math.sin(-0.14),
        speed: launchSpeed,
        angle: -0.14,
        fuel: maxFuel,
        maxFuel: maxFuel,
        boosting: false,
        inUpdraft: false,
        invuln: 0,
        squashX: 1.18,
        squashY: 0.85,
        flutter: 0,
        trail: []
      },
      items: [],
      hazards: [],
      result: null
    };

    for (var i = 0; i < 7; i++) spawnChunk(w);
    return w;
  }

  function finishFlight(w, evs) {
    if (w.over) return;
    w.phase = 'over';
    w.over = true;
    var distM = Math.round(w.distance);
    w.score = distM;
    var distBonus = Math.floor(distM / 7);
    var hoopBonus = w.hoops * 3;
    var zoneBonus = w.bestZone * 12;
    var totalCoins = Math.max(12, w.coinsRun + distBonus + hoopBonus + zoneBonus);
    w.result = {
      distance: distM,
      score: distM,
      coins: totalCoins,
      coinsCollected: w.coinsRun,
      hoops: w.hoops,
      zone: w.bestZone,
      maxAlt: Math.round(w.maxAlt),
      maxSpeed: Math.round(w.maxSpeed),
      bestCombo: w.bestCombo,
      actions: w.actions
    };
    evs.push({ type: 'flightEnd', result: w.result });
  }

  function demoAutopilot(w) {
    var p = w.plane;
    var out = { up: false, dive: false, boost: false };
    var targetY = 305 + Math.sin(w.animTime * 1.1) * 95;
    if (p.y > targetY + 25) out.up = true;
    else if (p.y < targetY - 35 && p.speed < 520) out.dive = true;
    if (p.speed < 360 && p.fuel > 25) out.boost = true;
    return out;
  }

  function step(w, dt, input) {
    dt = clamp(dt || 0, 0, 0.05);
    input = input || {};
    var evs = [];
    if (w.over) return evs;

    w.animTime += dt;
    if (!w.demo) w.time += dt;
    w.launchT = Math.max(0, w.launchT - dt);
    w.updraftSfxCd = Math.max(0, w.updraftSfxCd - dt);
    w.tailwindSfxCd = Math.max(0, w.tailwindSfxCd - dt);
    w.boostSfxCd = Math.max(0, w.boostSfxCd - dt);

    var p = w.plane;
    p.invuln = Math.max(0, p.invuln - dt);
    p.flutter = Math.max(0, p.flutter - dt);
    p.squashX = lerp(p.squashX, 1, Math.min(1, dt * 10));
    p.squashY = lerp(p.squashY, 1, Math.min(1, dt * 10));
    p.inUpdraft = false;

    // Resolve player vs demo input
    var up = false, dive = false, boost = false;
    if (w.demo) {
      var auto = demoAutopilot(w);
      up = auto.up;
      dive = auto.dive;
      boost = auto.boost;
      // Keep demo soaring endlessly
      if (p.speed < 340) p.speed = 420;
      if (p.fuel < 40) p.fuel = p.maxFuel;
    } else {
      up = !!input.up;
      dive = !!input.dive;
      boost = !!input.boost;

      // Track real player actions ONLY on real input in active play (never from flight/timers!)
      var edgeUp = up && !w.prevInput.up;
      var edgeDive = dive && !w.prevInput.dive;
      var edgeBoost = boost && !w.prevInput.boost;
      if (edgeUp || edgeDive || edgeBoost) {
        w.actions++;
        w.holdTick = 0;
      } else if (up || dive || boost) {
        w.holdTick += dt;
        if (w.holdTick >= 0.25) {
          w.holdTick -= 0.25;
          w.actions++;
        }
      } else {
        w.holdTick = 0;
      }
      w.prevInput.up = up;
      w.prevInput.dive = dive;
      w.prevInput.boost = boost;
    }

    // Landing slide-out phase
    if (w.phase === 'landing') {
      p.boosting = false;
      p.angle = lerp(p.angle, 0, Math.min(1, dt * 12));
      p.speed = Math.max(0, p.speed - 360 * dt);
      p.vx = p.speed;
      p.vy = 0;
      p.x += p.vx * dt;
      p.y = FLOOR_Y - 16;
      w.distance = Math.max(w.distance, (p.x - START_X) / PX_PER_M);
      w.score = Math.floor(w.distance);
      w.camX = Math.max(0, p.x - 270);
      if (p.speed <= 8) {
        finishFlight(w, evs);
      }
      return evs;
    }

    // --- Active Flight Aerodynamics ---
    var upg = w.upgrades;
    var maxSpeed = 940 + upg.launch * 45 + upg.boost * 18;
    var dragBase = (0.145 - upg.wings * 0.013) * lerp(0.92, 1.08, w.dda);
    var liftBoost = upg.wings * 18;

    // 1. Pitch steering
    var pitchRate = 2.45 + upg.wings * 0.08;
    if (up && !dive) {
      // Climbing: responsive pull-up
      var climbAuthority = clamp((p.speed - 75) / 210, 0.28, 1);
      p.angle -= pitchRate * climbAuthority * dt;
    } else if (dive && !up) {
      // Diving: crisp nose down to swoop and gain speed
      p.angle += pitchRate * 0.96 * dt;
    } else {
      // Gentle natural aerodynamic trim
      var trimAngle = p.speed > 260 ? 0.065 : lerp(0.32, 0.08, clamp((p.speed - 110) / 150, 0, 1));
      p.angle = lerp(p.angle, trimAngle, Math.min(1, dt * 1.45));
    }
    p.angle = clamp(p.angle, -0.78, 0.78);

    // 2. Paper-Booster («نفاث الورق 🚀»)
    if (boost && p.fuel > 0) {
      var wasBoosting = p.boosting;
      p.boosting = true;
      var burnRate = 56 - upg.boost * 2.5;
      p.fuel = Math.max(0, p.fuel - burnRate * dt);
      var thrust = 500 + upg.boost * 36;
      p.speed += thrust * dt;
      // Gently level out if diving hard during boost
      if (p.angle > 0.18 && !dive) p.angle = lerp(p.angle, 0.04, Math.min(1, dt * 3.5));
      if (!wasBoosting || w.boostSfxCd <= 0) {
        w.boostSfxCd = 0.24;
        p.squashX = 1.24;
        p.squashY = 0.80;
        evs.push({ type: 'boost', x: p.x, y: p.y, power: clamp(p.speed / maxSpeed, 0.4, 1) });
      }
    } else {
      p.boosting = false;
    }

    // 3. Swoop energy conversion (gravity speeds dives, gently slows steep climbs)
    var sinA = Math.sin(p.angle);
    if (sinA > 0) {
      p.speed += sinA * 460 * dt;
    } else {
      var climbDrag = 305 - upg.wings * 14;
      p.speed += sinA * climbDrag * dt;
    }

    // 4. Aerodynamic drag + gentle glide sink
    var speedDrag = dragBase * (p.speed * 0.85 + 75);
    p.speed = clamp(p.speed - speedDrag * dt, 65, maxSpeed);

    // Compute velocity vector + wing glide buoyancy
    p.vx = Math.max(55, Math.cos(p.angle) * p.speed);
    var sink = clamp(88 - liftBoost - p.speed * 0.14, 10, 82);
    p.vy = Math.sin(p.angle) * p.speed + sink;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Soft ceiling air cushion
    if (p.y < CEIL_Y + 18) {
      p.y = CEIL_Y + 18;
      if (p.angle < 0.06) p.angle = lerp(p.angle, 0.10, Math.min(1, dt * 10));
      if (p.vy < 0) p.vy = 0;
    }

    // Track flight stats
    w.distance = Math.max(w.distance, (p.x - START_X) / PX_PER_M);
    w.score = Math.floor(w.distance);
    var altM = Math.max(0, (FLOOR_Y - p.y) / PX_PER_M);
    if (altM > w.maxAlt) w.maxAlt = altM;
    if (p.speed > w.maxSpeed) w.maxSpeed = p.speed;

    // Check zone transitions
    var newZone = zoneIndexForDist(w.distance);
    if (newZone > w.zone) {
      w.zone = newZone;
      if (newZone > w.bestZone) w.bestZone = newZone;
      evs.push({ type: 'zone', zone: newZone, name: ZONES[newZone].name, icon: ZONES[newZone].icon, x: p.x, y: p.y });
    }

    // Camera follows plane smoothly, placing plane in left-third for maximum forward visibility
    var camLead = lerp(260, 215, clamp((p.speed - 350) / 550, 0, 1));
    w.camX = Math.max(0, p.x - camLead);

    // Compact flight ribbon trail (fixed bounded cap)
    p.trail.push({ x: p.x, y: p.y, boost: p.boosting });
    if (p.trail.length > 22) p.trail.shift();

    // Stream chunks ahead and prune far behind camera
    while (w.spawnX < w.camX + W + 900) {
      spawnChunk(w);
    }
    var pruneX = w.camX - 280;
    while (w.items.length && w.items[0].x < pruneX) w.items.shift();
    while (w.hazards.length && w.hazards[0].x < pruneX) w.hazards.shift();

    // --- Interactive Items ---
    var coinMagnet = lerp(68, 48, w.dda);
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.got) continue;

      if (it.type === 'coin') {
        var cdx = it.x - p.x, cdy = it.y - p.y;
        var cd = Math.sqrt(cdx * cdx + cdy * cdy) || 1;
        if (cd < coinMagnet) {
          it.x -= (cdx / cd) * 420 * dt;
          it.y -= (cdy / cd) * 420 * dt;
        }
        if (cd < 38) {
          it.got = true;
          w.coinsRun += 1;
          p.fuel = Math.min(p.maxFuel, p.fuel + 4);
          evs.push({ type: 'coin', x: it.x, y: it.y, count: w.coinsRun });
        }
      } else if (it.type === 'hoop') {
        // Reaction cue when hoop enters forward view
        if (!it.cued && !w.demo && it.x - p.x < 560 && it.x > p.x + 120) {
          it.cued = true;
          evs.push({ type: 'cue', x: it.x, y: it.y });
        }
        var hdx = Math.abs(p.x - it.x);
        var hdy = Math.abs(p.y - it.y);
        if (hdx < 34 && hdy < it.r + 16) {
          it.got = true;
          w.hoops++;
          w.combo++;
          if (w.combo > w.bestCombo) w.bestCombo = w.combo;
          w.coinsRun += 5;
          p.speed = Math.min(maxSpeed, p.speed + 135);
          p.fuel = Math.min(p.maxFuel, p.fuel + 30);
          p.squashX = 1.28;
          p.squashY = 0.78;
          evs.push({ type: 'hoop', x: it.x, y: it.y, combo: w.combo, coins: 5 });
        }
      } else if (it.type === 'fan') {
        var inX = Math.abs(p.x - it.x) < it.w * 0.62;
        var inY = p.y > it.y - it.h && p.y < it.y;
        if (inX && inY) {
          p.inUpdraft = true;
          p.y -= 235 * dt;
          p.angle = lerp(p.angle, -0.34, Math.min(1, dt * 4.5));
          p.speed = Math.min(maxSpeed, p.speed + 165 * dt);
          p.fuel = Math.min(p.maxFuel, p.fuel + 28 * dt);
          if (w.updraftSfxCd <= 0) {
            w.updraftSfxCd = 0.36;
            evs.push({ type: 'updraft', x: p.x, y: p.y });
          }
        }
      } else if (it.type === 'tailwind') {
        if (Math.abs(p.x - it.x) < it.w * 0.56 && Math.abs(p.y - it.y) < it.h * 0.64) {
          p.speed = Math.min(maxSpeed, p.speed + 380 * dt);
          p.fuel = Math.min(p.maxFuel, p.fuel + 26 * dt);
          p.angle = lerp(p.angle, -0.06, Math.min(1, dt * 5));
          if (w.tailwindSfxCd <= 0) {
            w.tailwindSfxCd = 0.34;
            evs.push({ type: 'tailwind', x: p.x, y: p.y });
          }
        }
      } else if (it.type === 'bumper') {
        it.squash = Math.max(0, it.squash - dt * 4);
        it.cd = Math.max(0, it.cd - dt);
        if (it.cd <= 0 && Math.abs(p.x - it.x) < it.w * 0.58 + 20 && Math.abs(p.y - it.y) < it.h * 0.58 + 22) {
          it.cd = 0.45;
          it.squash = 1;
          var big = it.style === 'trampoline';
          p.y = it.y - it.h * 0.5 - 24;
          p.angle = big ? -0.52 : -0.42;
          p.speed = Math.min(maxSpeed, Math.max(p.speed + (big ? 160 : 110), big ? 560 : 480));
          p.fuel = Math.min(p.maxFuel, p.fuel + 16);
          p.squashX = 0.80;
          p.squashY = 1.28;
          w.coinsRun += 2;
          evs.push({ type: 'bounce', style: it.style, x: it.x, y: it.y });
        }
      } else if (it.type === 'balloon') {
        it.y = it.baseY + Math.sin(w.animTime * 2.4 + it.phase) * 24;
        var bdx = p.x - it.x, bdy = p.y - it.y;
        if (bdx * bdx + bdy * bdy < (it.r + 24) * (it.r + 24)) {
          it.got = true;
          w.coinsRun += 3;
          p.angle = Math.min(p.angle, -0.28);
          p.speed = Math.min(maxSpeed, p.speed + 95);
          p.fuel = Math.min(p.maxFuel, p.fuel + 14);
          p.squashX = 1.20;
          p.squashY = 0.84;
          evs.push({ type: 'balloon', x: it.x, y: it.y, colorIdx: it.colorIdx });
        }
      }
    }

    // --- Soft Zone Hazards ---
    for (var hi = 0; hi < w.hazards.length; hi++) {
      var hz = w.hazards[hi];
      if (hz.kind === 'ball') {
        hz.y = hz.baseY - Math.abs(Math.sin(w.animTime * hz.freq + hz.phase)) * hz.amp;
      } else if (hz.kind === 'kite') {
        hz.y = hz.baseY + Math.sin(w.animTime * hz.freq + hz.phase) * hz.amp;
      }
      if (hz.hit || p.invuln > 0) continue;

      var collided = false;
      if (hz.kind === 'books' || hz.kind === 'clips') {
        collided = Math.abs(p.x - hz.x) < hz.w * 0.48 + 18 && Math.abs(p.y - hz.y) < hz.h * 0.48 + 14;
      } else {
        var hzx = p.x - hz.x, hzy = p.y - hz.y;
        collided = hzx * hzx + hzy * hzy < (hz.r + 16) * (hz.r + 16);
      }

      if (collided) {
        hz.hit = true;
        if (w.demo) {
          p.angle = -0.28;
          continue;
        }
        p.invuln = 0.72;
        p.flutter = 0.45;
        p.speed = Math.max(175, p.speed * 0.68);
        p.angle = hz.kind === 'clips' ? 0.24 : -0.22;
        p.squashX = 0.76;
        p.squashY = 1.26;
        w.combo = 0;
        evs.push({ type: 'bump', kind: hz.kind, x: p.x, y: p.y });
      }
    }

    // --- Floor Contact: Forgiving Skims or Gentle Landing ---
    if (p.y >= FLOOR_Y - 16) {
      p.y = FLOOR_Y - 16;
      if (w.demo) {
        p.angle = -0.32;
        p.speed = Math.max(p.speed, 440);
      } else if (p.speed > 250 && w.skims < 2) {
        w.skims++;
        p.speed *= 0.76;
        p.angle = -0.24;
        p.squashX = 1.26;
        p.squashY = 0.76;
        evs.push({ type: 'skim', x: p.x, y: FLOOR_Y - 12, skims: w.skims });
      } else {
        w.phase = 'landing';
        p.angle = 0;
        p.speed = Math.min(p.speed, 210);
        p.squashX = 1.22;
        p.squashY = 0.80;
        evs.push({ type: 'touchdown', x: p.x, y: FLOOR_Y - 12 });
      }
    }

    return evs;
  }

  function defaultSave() {
    return {
      v: SAVE_VERSION,
      coins: 0,
      bestDist: 0,
      flights: 0,
      bestZone: 0,
      upgrades: { launch: 0, wings: 0, boost: 0 },
      skins: [0],
      skin: 0
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return d;
    d.coins = Math.max(0, raw.coins | 0);
    d.bestDist = Math.max(0, raw.bestDist | 0);
    d.flights = Math.max(0, raw.flights | 0);
    d.bestZone = clamp(raw.bestZone | 0, 0, ZONES.length - 1);
    d.upgrades = normUpgrades(raw.upgrades);
    if (Array.isArray(raw.skins)) {
      var seen = { 0: true };
      var out = [0];
      for (var i = 0; i < raw.skins.length; i++) {
        var id = raw.skins[i] | 0;
        if (id >= 0 && id < SKINS.length && !seen[id]) { seen[id] = true; out.push(id); }
      }
      d.skins = out;
    }
    var sk = raw.skin | 0;
    d.skin = d.skins.indexOf(sk) !== -1 ? sk : 0;
    return d;
  }

  function upgradeCost(key, level) {
    for (var i = 0; i < UPGRADES.length; i++) {
      if (UPGRADES[i].id === key) {
        if (level < 0 || level >= UPGRADES[i].costs.length) return -1;
        return UPGRADES[i].costs[level];
      }
    }
    return -1;
  }

  function buyUpgrade(save, key) {
    if (!save || !save.upgrades || !Object.prototype.hasOwnProperty.call(save.upgrades, key)) return 'invalid';
    var lvl = save.upgrades[key] | 0;
    if (lvl >= MAX_UPGRADE_TIER) return 'max';
    var cost = upgradeCost(key, lvl);
    if (cost < 0) return 'invalid';
    if (save.coins < cost) return 'poor';
    save.coins -= cost;
    save.upgrades[key] = lvl + 1;
    return 'buy';
  }

  function buySkin(save, idx) {
    if (!save || idx < 0 || idx >= SKINS.length) return 'invalid';
    if (save.skins.indexOf(idx) !== -1) {
      save.skin = idx;
      return 'equip';
    }
    var cost = SKINS[idx].cost;
    if (save.coins < cost) return 'poor';
    save.coins -= cost;
    save.skins.push(idx);
    save.skin = idx;
    return 'buy';
  }

  function applyResult(save, res) {
    var isNewBest = res.distance > save.bestDist;
    save.flights++;
    save.coins += res.coins;
    if (isNewBest) save.bestDist = res.distance;
    if (res.zone > save.bestZone) save.bestZone = res.zone;
    res.isNewBest = isNewBest;
    return save;
  }

  function nextGoal(save) {
    var best = null;
    for (var i = 0; i < UPGRADES.length; i++) {
      var u = UPGRADES[i];
      var lvl = save.upgrades[u.id] | 0;
      if (lvl < MAX_UPGRADE_TIER) {
        var c = u.costs[lvl];
        if (!best || c < best.cost) {
          best = { kind: 'upgrade', id: u.id, name: u.name, icon: u.icon, cost: c, tier: lvl + 1 };
        }
      }
    }
    for (var s = 0; s < SKINS.length; s++) {
      if (save.skins.indexOf(s) === -1) {
        var sk = SKINS[s];
        if (!best || sk.cost < best.cost) {
          best = { kind: 'skin', id: sk.id, name: sk.name, icon: sk.icon, cost: sk.cost };
        }
      }
    }
    return best;
  }

  function publicState(w, screen) {
    var p = w.plane;
    return {
      screen: screen,
      phase: screen === 'play' || screen === 'pause' ? w.phase : screen,
      paused: screen === 'pause',
      time: +w.time.toFixed(3),
      score: w.score,
      distance: +w.distance.toFixed(1),
      actions: w.actions,
      zone: w.zone,
      zoneName: ZONES[w.zone].name,
      coins: w.coinsRun,
      hoops: w.hoops,
      combo: w.combo,
      speed: Math.round(p.speed),
      fuel: Math.round(p.fuel),
      maxFuel: Math.round(p.maxFuel),
      boosting: p.boosting,
      x: Math.round(p.x),
      y: Math.round(p.y),
      angle: +p.angle.toFixed(3),
      skin: w.skin,
      over: w.over
    };
  }

  return {
    W: W, H: H, CEIL_Y: CEIL_Y, FLOOR_Y: FLOOR_Y,
    START_X: START_X, LAUNCH_Y: LAUNCH_Y, PX_PER_M: PX_PER_M,
    SAVE_VERSION: SAVE_VERSION, MAX_UPGRADE_TIER: MAX_UPGRADE_TIER,
    ZONES: ZONES, UPGRADES: UPGRADES, SKINS: SKINS,
    zoneIndexForDist: zoneIndexForDist,
    upgradeCost: upgradeCost,
    nextGoal: nextGoal,
    create: create,
    step: step,
    loadSave: loadSave,
    applyResult: applyResult,
    buyUpgrade: buyUpgrade,
    buySkin: buySkin,
    publicState: publicState
  };
});

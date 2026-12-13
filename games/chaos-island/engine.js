/* Chaos Island (جزيرة الفوضى — Treasure Drop Dash): pure deterministic simulation engine.
 * 45-second Golden Star & Rainbow Crown scramble on a 3D tropical island!
 * Stars & crowns constantly rain onto platforms while 1 clear, telegraphed disaster
 * (flood, meteor, wind, coconuts) sweeps every 12 seconds. 1P vs lively bots or 2P local duel.
 * Zero DOM, zero Kit, zero Math.random: all randomness flows through a seeded PRNG. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChaosEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SAVE_VERSION = 5;
  var MATCH_TIME = 45.0;
  var DISASTER_EVERY = 12.0;
  var DISASTER_WARN = 1.6;
  var DISASTER_DUR = 7.2;

  var ISLAND_MIN_X = -10.0;
  var ISLAND_MAX_X = 10.0;
  var SEA_KILL_Y = -1.15;
  var GROUND_Y = 0.3;

  var GRAVITY = 30.0;
  var MOVE_SPEED = 8.4;
  var JUMP_V = 14.4;
  var DRUM_BOUNCE_V = 16.4;
  var COYOTE_TIME = 0.13;
  var JUMP_BUFFER = 0.15;
  var ACTOR_R = 0.44;
  var ACTOR_H = 1.25;

  var PLATFORMS = [
    { id: 'ground',         x1: -10.0, x2: 10.0, y: 0.30, solid: true,  tier: 0 },
    { id: 'crate_w1',       x1: -9.2,  x2: -7.2, y: 1.65, solid: false, tier: 1 },
    { id: 'crate_mid_l',    x1: -3.2,  x2: -1.7, y: 1.65, solid: false, tier: 1 },
    { id: 'crate_e1',       x1:  4.0,  x2:  6.0, y: 1.75, solid: false, tier: 1 },
    { id: 'west_deck',      x1: -7.7,  x2: -4.4, y: 3.00, solid: false, tier: 2 },
    { id: 'bridge',         x1: -4.4,  x2: -1.6, y: 3.00, solid: false, tier: 2 },
    { id: 'shelter_roof',   x1: -1.6,  x2:  1.6, y: 3.00, solid: false, tier: 2 },
    { id: 'east_deck',      x1:  5.2,  x2:  9.0, y: 3.30, solid: false, tier: 2 },
    { id: 'west_top',       x1: -7.0,  x2: -4.8, y: 4.65, solid: false, tier: 3 },
    { id: 'lighthouse_top', x1: -1.4,  x2:  1.4, y: 4.95, solid: false, tier: 3 },
    { id: 'east_top',       x1:  5.8,  x2:  8.4, y: 4.85, solid: false, tier: 3 }
  ];

  var SHELTER = { x1: -1.5, x2: 1.5, y1: 0.3, y2: 2.92 };
  var DRUM = { x: 2.75, y: 0.3, r: 1.0 };

  // Four super clear, telegraphed tropical disasters sweeping every 12 seconds!
  var DISASTERS = [
    { id: 'meteor',   name: 'وابل النيازك',      hint: 'اهرب من الدوائر الحمراء!', color: '#ff5238' },
    { id: 'flood',    name: 'طوفان الحمم',       hint: 'اصعد للمنصّات العالية!',    color: '#ff7a1a' },
    { id: 'wind',     name: 'إعصار الرياح',      hint: 'اختبئ أو اقفز فوقه!',       color: '#2ad4ff' },
    { id: 'coconuts', name: 'جوز الهند العملاق', hint: 'اقفز فوق الكرات!',          color: '#c97b38' }
  ];
  var DISASTER_MAP = {};
  for (var di = 0; di < DISASTERS.length; di++) DISASTER_MAP[DISASTERS[di].id] = DISASTERS[di];

  var COLORS = [
    { id: 'blue',  name: 'أزرق البحر',    hex: 0x2ea8ff, cost: 0 },
    { id: 'coral', name: 'مرجاني',        hex: 0xff5a7a, cost: 0 },
    { id: 'sunny', name: 'أصفر الشمس',    hex: 0xffc824, cost: 25 },
    { id: 'mint',  name: 'أخضر الغابة',   hex: 0x38d878, cost: 40 },
    { id: 'berry', name: 'بنفسجي التوت',  hex: 0x9b5cff, cost: 55 },
    { id: 'mango', name: 'برتقالي المانجو', hex: 0xff8524, cost: 75 },
    { id: 'pink',  name: 'فلامنغو',       hex: 0xff6ec7, cost: 95 },
    { id: 'cyan',  name: 'فيروزي',        hex: 0x1ee3cf, cost: 120 }
  ];

  var HATS = [
    { id: 'none',   name: 'بلا قبعة',      cost: 0 },
    { id: 'leaf',   name: 'ورقة نخيل',     cost: 20 },
    { id: 'shades', name: 'نظارة شمس',     cost: 35 },
    { id: 'pirate', name: 'قبعة قراصنة',   cost: 55 },
    { id: 'party',  name: 'قبعة حفلة',     cost: 70 },
    { id: 'viking', name: 'خوذة الفايكنغ', cost: 95 },
    { id: 'dino',   name: 'قبعة ديناصور',  cost: 120 },
    { id: 'crown',  name: 'تاج الجزيرة',   cost: 160 }
  ];

  var BOT_LOOKS = [
    { color: 2, hat: 1 },
    { color: 3, hat: 4 },
    { color: 4, hat: 2 }
  ];

  // Rich star/crown drop zones across all tiers of the island.
  var DROP_SPOTS = [
    { x: -8.2, y: 2.3, tier: 1 }, { x: -6.0, y: 3.7, tier: 2 }, { x: -5.9, y: 5.35, tier: 3 },
    { x: -3.0, y: 3.7, tier: 2 }, { x:  0.0, y: 3.7, tier: 2 }, { x:  0.0, y: 5.65, tier: 3 },
    { x:  2.75, y: 2.2, tier: 1 }, { x:  5.0, y: 2.45, tier: 1 }, { x:  7.0, y: 4.0, tier: 2 },
    { x:  7.1, y: 5.55, tier: 3 }, { x: -5.6, y: 1.05, tier: 0 }, { x:  5.6, y: 1.05, tier: 0 },
    { x: -1.8, y: 1.05, tier: 0 }, { x:  1.4, y: 1.05, tier: 0 }, { x: -8.0, y: 1.05, tier: 0 },
    { x:  8.0, y: 1.05, tier: 0 }
  ];

  function makeRng(seed) {
    var s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      return ((s >>> 0) % 1000000) / 1000000;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ---------------------------------------------------------- save helpers */
  function defaultSave() {
    return {
      v: SAVE_VERSION, coins: 0, bestScore: 0, bestStars: 0, wins: 0,
      color: 0, hat: 0,
      ownedColors: [1, 1, 0, 0, 0, 0, 0, 0],
      ownedHats: [1, 0, 0, 0, 0, 0, 0, 0],
      coachDone: false
    };
  }

  function loadSave(raw) {
    var s = defaultSave();
    if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return s;
    if (typeof raw.coins === 'number' && raw.coins >= 0 && isFinite(raw.coins)) s.coins = Math.floor(raw.coins);
    if (typeof raw.bestScore === 'number' && raw.bestScore >= 0 && isFinite(raw.bestScore)) s.bestScore = Math.floor(raw.bestScore);
    if (typeof raw.bestStars === 'number' && raw.bestStars >= 0 && isFinite(raw.bestStars)) s.bestStars = clamp(Math.floor(raw.bestStars), 0, 3);
    if (typeof raw.wins === 'number' && raw.wins >= 0 && isFinite(raw.wins)) s.wins = Math.floor(raw.wins);
    if (Array.isArray(raw.ownedColors)) for (var i = 0; i < COLORS.length; i++) if (raw.ownedColors[i]) s.ownedColors[i] = 1;
    if (Array.isArray(raw.ownedHats)) for (var j = 0; j < HATS.length; j++) if (raw.ownedHats[j]) s.ownedHats[j] = 1;
    var ci = typeof raw.color === 'number' ? Math.floor(raw.color) : 0;
    if (ci >= 0 && ci < COLORS.length && s.ownedColors[ci]) s.color = ci;
    var hi = typeof raw.hat === 'number' ? Math.floor(raw.hat) : 0;
    if (hi >= 0 && hi < HATS.length && s.ownedHats[hi]) s.hat = hi;
    s.coachDone = !!raw.coachDone;
    return s;
  }

  function buyOrEquip(save, kind, index) {
    var list = kind === 'color' ? COLORS : HATS;
    var owned = kind === 'color' ? save.ownedColors : save.ownedHats;
    if (index < 0 || index >= list.length) return 'invalid';
    if (owned[index]) {
      if (kind === 'color') save.color = index; else save.hat = index;
      return 'equip';
    }
    var cost = list[index].cost;
    if (save.coins < cost) return 'poor';
    save.coins -= cost;
    owned[index] = 1;
    if (kind === 'color') save.color = index; else save.hat = index;
    return 'buy';
  }

  /* ---------------------------------------------------------- difficulty knobs */
  function difficultyParams(tier, level) {
    var d = clamp(typeof level === 'number' ? level : ((tier || 2) - 1) / 4, 0, 1);
    return {
      telegraph: lerp(1.52, 0.88, d),
      meteorEvery: lerp(0.95, 0.52, d),
      coconutEvery: lerp(1.20, 0.68, d),
      coconutSpeed: lerp(7.2, 10.6, d),
      windPull: lerp(18.0, 27.0, d),
      windSpeed: lerp(4.6, 6.8, d),
      floodPeak: lerp(2.32, 2.52, d),
      botSkill: lerp(0.36, 0.84, d),
      botSpeed: lerp(0.62, 0.96, d)
    };
  }

  function inShelter(a) {
    return a.x >= SHELTER.x1 && a.x <= SHELTER.x2 && a.y >= SHELTER.y1 - 0.1 && a.y <= SHELTER.y2;
  }

  function shuffleIds(rng) {
    var list = DISASTERS.map(function (d) { return d.id; });
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    return list;
  }

  function surfaceYAt(x, nearY) {
    var best = GROUND_Y, bestDist = Infinity;
    for (var i = 0; i < PLATFORMS.length; i++) {
      var p = PLATFORMS[i];
      if (x >= p.x1 && x <= p.x2) {
        if (nearY != null) {
          var d = Math.abs(p.y - nearY);
          if (d < bestDist) { bestDist = d; best = p.y; }
        } else if (p.y > best) {
          best = p.y;
        }
      }
    }
    return best;
  }

  function makeActor(opts) {
    return {
      id: opts.id, slot: opts.slot, isHuman: !!opts.isHuman,
      humanIndex: opts.humanIndex != null ? opts.humanIndex : -1,
      colorIndex: opts.colorIndex, hatIndex: opts.hatIndex,
      x: opts.x, y: opts.y, zOff: opts.zOff || 0,
      vx: 0, vy: 0, facing: opts.facing || 1,
      ground: true, platId: 'ground', coyote: 0, jumpBuf: 0, jumpHeld: false, dropT: 0,
      alive: true, ghost: false, invuln: 0, hurtT: 0, bumpCd: 0,
      squash: 1, runPhase: 0, walk: 0,
      stars: 0, crowns: 0, coins: 0, score: 0, combo: 0, comboT: 0,
      sheltered: false, aiTargetX: opts.x, aiThink: 0
    };
  }

  /* ---------------------------------------------------------- create world */
  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 1337) >>> 0;
    var rng = makeRng(seed);
    var duo = !!opts.duo;
    var tier = clamp(opts.tier || 2, 1, 5);
    var level = typeof opts.level === 'number' ? clamp(opts.level, 0, 1) : (tier - 1) / 4;
    var p1Color = opts.p1Color != null ? opts.p1Color : 0;
    var p1Hat = opts.p1Hat != null ? opts.p1Hat : 0;
    var p2Color = p1Color === 1 ? 0 : 1;
    var p2Hat = opts.p2Hat != null ? opts.p2Hat : 0;
    var schedule = Array.isArray(opts.schedule) && opts.schedule.length ? opts.schedule.slice() : shuffleIds(rng);

    var actors = [];
    actors.push(makeActor({ id: 'p1', slot: 0, isHuman: true, humanIndex: 0, colorIndex: p1Color, hatIndex: p1Hat, x: -3.2, y: GROUND_Y, facing: 1 }));
    if (duo) {
      actors.push(makeActor({ id: 'p2', slot: 1, isHuman: true, humanIndex: 1, colorIndex: p2Color, hatIndex: p2Hat, x: 3.4, y: GROUND_Y, facing: -1 }));
    }
    var botCount = duo ? 2 : 3;
    var botXs = duo ? [-7.6, 7.6] : [-7.8, 0.2, 7.6];
    for (var b = 0; b < botCount; b++) {
      var look = BOT_LOOKS[b % BOT_LOOKS.length];
      actors.push(makeActor({
        id: 'bot' + b, slot: actors.length, isHuman: false,
        colorIndex: look.color === p1Color ? (look.color + 2) % COLORS.length : look.color,
        hatIndex: look.hat, x: botXs[b], y: GROUND_Y,
        zOff: ((b % 3) - 1) * 0.38, facing: botXs[b] < 0 ? 1 : -1
      }));
    }

    var world = {
      seed: seed, rng: rng, duo: duo, tier: tier, level: level,
      phase: opts.ready ? 'ready' : 'scramble',
      matchTime: MATCH_TIME, t: 0, timeLeft: MATCH_TIME, frames: 0,
      wave: 0, disaster: '', disasterState: 'calm', disasterT: 0,
      nextDisasterAt: 8.5, // first clear telegraphed sweep arrives at ~8.5s, then every 12s!
      schedule: schedule, bag: schedule.slice(),
      actors: actors,
      coins: [], // Golden Stars (kind='star', val=1) & Rainbow Crowns (kind='crown', val=5)
      nextCoinId: 1,
      starAcc: 0, crownAcc: 9.0,
      meteors: [], bolts: [], coconuts: [], cracks: [], tornado: null,
      lavaY: -1.65, lavaTargetY: -1.65, drumBounceT: 0, quakeShake: 0,
      spawnAcc: 0, fever: false,
      humanMoved: false, finished: false, result: null, events: []
    };

    seedInitialTreasures(world);
    return world;
  }

  function launch(world) {
    if (!world || world.phase !== 'ready') return false;
    world.phase = 'scramble';
    world.t = 0;
    world.timeLeft = world.matchTime;
    return true;
  }

  function nextDisasterId(world) {
    if (!world.bag.length) world.bag = shuffleIds(world.rng);
    if (world.bag[0] === world.disaster && world.bag.length > 1) {
      var tmp = world.bag[0]; world.bag[0] = world.bag[1]; world.bag[1] = tmp;
    }
    return world.bag.shift();
  }

  function clearHazards(world) {
    world.meteors.length = 0;
    world.bolts.length = 0;
    world.coconuts.length = 0;
    world.cracks.length = 0;
    world.tornado = null;
    world.lavaTargetY = -1.65;
    world.quakeShake = 0;
    world.spawnAcc = 0;
  }

  /* ---------------------------------------------------------- treasure rain */
  function addTreasure(world, x, targetY, kind, fromSky) {
    var startY = fromSky ? targetY + 8.5 + world.rng() * 3.5 : targetY;
    var c = {
      id: world.nextCoinId++,
      kind: kind || 'star', // 'star' (+1) or 'crown' (+5 rainbow!)
      val: kind === 'crown' ? 5 : 1,
      x: clamp(x, -9.2, 9.2),
      y: startY,
      targetY: targetY,
      vx: 0,
      vy: fromSky ? -1.5 : 0,
      landed: !fromSky,
      taken: false,
      phase: world.rng() * 6.28,
      ttl: kind === 'crown' ? 14.0 : 16.0
    };
    world.coins.push(c);
    return c;
  }

  function seedInitialTreasures(world) {
    // Immediate tempting stars right beside P1/P2 + a glowing Rainbow Crown on center roof!
    addTreasure(world, -1.6, 1.15, 'star', false);
    addTreasure(world,  1.6, 1.15, 'star', false);
    addTreasure(world, -5.8, 3.7,  'star', false);
    addTreasure(world,  6.8, 4.0,  'star', false);
    addTreasure(world, -8.2, 2.3,  'star', false);
    addTreasure(world,  5.0, 2.45, 'star', false);
    addTreasure(world,  0.0, 3.85, 'crown', false);
  }

  function spawnFallingTreasure(world, kind) {
    var highOnly = world.disaster === 'flood' && world.disasterState !== 'calm';
    var pool = [];
    for (var i = 0; i < DROP_SPOTS.length; i++) {
      var sp = DROP_SPOTS[i];
      if (highOnly && sp.tier < 2) continue;
      if (kind === 'crown' && sp.tier < 1) continue;
      var crowded = false;
      for (var j = 0; j < world.coins.length; j++) {
        if (!world.coins[j].taken && Math.hypot(world.coins[j].x - sp.x, world.coins[j].targetY - sp.y) < 1.8) { crowded = true; break; }
      }
      if (!crowded) pool.push(sp);
    }
    var pick = pool.length ? pool[Math.floor(world.rng() * pool.length)] : DROP_SPOTS[Math.floor(world.rng() * DROP_SPOTS.length)];
    var c = addTreasure(world, pick.x + (world.rng() - 0.5) * 0.6, pick.y, kind, true);
    if (kind === 'crown') world.events.push({ type: 'crownDrop', x: c.x, y: c.targetY });
  }

  function updateTreasures(world, dt) {
    var activeStars = 0, activeCrowns = 0;
    for (var i = world.coins.length - 1; i >= 0; i--) {
      var c = world.coins[i];
      if (c.taken) { world.coins.splice(i, 1); continue; }
      c.ttl -= dt;
      if (c.ttl <= 0 && world.phase === 'scramble') { world.coins.splice(i, 1); continue; }
      if (!c.landed) {
        c.vy = Math.max(-9.5, c.vy - 12.0 * dt);
        c.x = clamp(c.x + c.vx * dt, -9.2, 9.2);
        c.vx *= Math.max(0, 1 - 2.5 * dt);
        c.y += c.vy * dt;
        if (c.y <= c.targetY) {
          c.y = c.targetY;
          c.vy = 0; c.vx = 0; c.landed = true;
        }
      }
      if (c.kind === 'crown') activeCrowns++; else activeStars++;
    }
    if (world.phase !== 'scramble') return;
    // Constant joyful star rain (faster during final 10s Treasure Fever!)
    var maxStars = world.fever ? 11 : 8;
    var rate = world.fever ? 0.55 : 0.95;
    world.starAcc -= dt;
    if (world.starAcc <= 0 && activeStars < maxStars) {
      world.starAcc = rate;
      spawnFallingTreasure(world, 'star');
    }
    world.crownAcc -= dt;
    if (world.crownAcc <= 0 && activeCrowns < (world.fever ? 2 : 1)) {
      world.crownAcc = world.fever ? 6.5 : 11.5;
      spawnFallingTreasure(world, 'crown');
    }
  }

  /* ---------------------------------------------------------- bonk / spill */
  function bonkActor(world, a, knockX, knockY, reason) {
    if (!a.alive || a.invuln > 0) return false;
    a.invuln = 1.4;
    a.hurtT = 0.45;
    a.vx = clamp(knockX || 0, -9.5, 9.5);
    a.vy = Math.max(6.2, knockY || 8.0);
    a.ground = false;
    a.squash = 0.62;
    a.combo = 0; a.comboT = 0;
    // Spill up to 2 loose golden stars onto the island instead of eliminating the player!
    var dropCount = Math.min(2, a.stars);
    a.stars -= dropCount;
    a.score = Math.max(0, a.score - dropCount * 10);
    for (var s = 0; s < dropCount; s++) {
      var sx = clamp(a.x + (s === 0 ? -1.4 : 1.4), -8.8, 8.8);
      var sy = surfaceYAt(sx, a.y) + 0.85;
      var sc = addTreasure(world, sx, sy, 'star', false);
      sc.y = a.y + 1.1; sc.vy = 5.5; sc.vx = (s === 0 ? -2.4 : 2.4); sc.landed = false;
    }
    world.events.push({ type: 'hit', actorId: a.id, isHuman: a.isHuman, humanIndex: a.humanIndex, x: a.x, y: a.y, reason: reason, dropped: dropCount });
    return true;
  }

  function rescueFromSea(world, a) {
    bonkActor(world, a, -Math.sign(a.x || 1) * 3.5, 9.0, 'sea');
    a.x = clamp(a.x, -6.5, 6.5);
    a.y = Math.max(3.6, world.lavaY + 1.8);
    a.vx = 0; a.vy = 3.5;
    a.invuln = 1.6;
  }

  /* ---------------------------------------------------------- disasters */
  function pickTargetX(world) {
    var cands = [];
    for (var i = 0; i < world.actors.length; i++) {
      var a = world.actors[i];
      if (!a.alive) continue;
      cands.push(a);
      if (a.isHuman) cands.push(a);
    }
    if (!cands.length) return lerp(-8.8, 8.8, world.rng());
    var p = cands[Math.floor(world.rng() * cands.length)];
    return clamp(p.x + (world.rng() - 0.5) * 1.1, -9.0, 9.0);
  }

  function spawnMeteor(world, params) {
    var tx = world.rng() < 0.55 ? pickTargetX(world) : lerp(-9.0, 9.0, world.rng());
    var ty = world.rng() < 0.45 ? surfaceYAt(tx, null) : GROUND_Y;
    world.meteors.push({ x: tx, y: ty + 16.0, tx: tx, ty: ty, t: 0, telegraph: params.telegraph, hit: false, fade: 0, r: 1.42 });
    world.events.push({ type: 'telegraph', kind: 'meteor', x: tx, y: ty });
  }

  function spawnCoconut(world, params) {
    var dir = world.rng() < 0.5 ? 1 : -1;
    var high = world.rng() < 0.25;
    var startX = high ? (dir > 0 ? -7.4 : 8.6) : (dir > 0 ? -10.4 : 10.4);
    var startY = high ? 3.85 : GROUND_Y + 0.92;
    world.coconuts.push({ x: startX, y: startY, vx: dir * params.coconutSpeed, vy: 0, r: 0.92, rot: 0, warnT: 0.78, dir: dir, alive: true });
    world.events.push({ type: 'telegraph', kind: 'coconuts', x: startX, y: startY, dir: dir });
  }

  function stepDisasterCycle(world, dt, params) {
    if (world.disasterState === 'calm') {
      world.lavaTargetY = -1.65;
      if (world.t >= world.nextDisasterAt && world.timeLeft > 4.0) {
        world.wave += 1;
        world.disaster = nextDisasterId(world);
        world.disasterState = 'warn';
        world.disasterT = 0;
        world.events.push({ type: 'disasterWarn', disaster: world.disaster, wave: world.wave });
      }
      return;
    }

    world.disasterT += dt;
    if (world.disasterState === 'warn') {
      if (world.disasterT >= DISASTER_WARN) {
        world.disasterState = 'active';
        world.disasterT = 0;
        world.spawnAcc = 0.15;
        world.events.push({ type: 'disasterStart', disaster: world.disaster, wave: world.wave });
      }
      return;
    }

    // Active sweep (7.2s)
    var d = world.disaster;
    if (d === 'meteor') {
      world.spawnAcc -= dt;
      if (world.spawnAcc <= 0 && world.disasterT < DISASTER_DUR - 1.1) {
        world.spawnAcc = params.meteorEvery * (0.85 + world.rng() * 0.3);
        spawnMeteor(world, params);
      }
    } else if (d === 'flood') {
      if (world.disasterT < 2.6) {
        var u = clamp(world.disasterT / 2.6, 0, 1);
        world.lavaTargetY = lerp(-1.65, params.floodPeak, u * u * (3 - 2 * u));
      } else if (world.disasterT < DISASTER_DUR - 1.4) {
        world.lavaTargetY = params.floodPeak + Math.sin(world.disasterT * 3.5) * 0.12;
      } else {
        var r = clamp((world.disasterT - (DISASTER_DUR - 1.4)) / 1.4, 0, 1);
        world.lavaTargetY = lerp(params.floodPeak, -1.65, r);
      }
      for (var fi = 0; fi < world.actors.length; fi++) {
        var fa = world.actors[fi];
        if (fa.alive && fa.y < world.lavaY - 0.08) bonkActor(world, fa, (world.rng() - 0.5) * 3.0, 11.2, 'flood');
      }
    } else if (d === 'wind') {
      if (!world.tornado) {
        var sDir = world.rng() < 0.5 ? 1 : -1;
        world.tornado = { x: sDir > 0 ? -9.4 : 9.4, vx: sDir * params.windSpeed, r: 1.5, t: 0, active: false };
        world.events.push({ type: 'telegraph', kind: 'wind', x: world.tornado.x, y: GROUND_Y });
      }
      var tor = world.tornado;
      tor.t += dt;
      tor.active = tor.t > 0.65;
      if (tor.active) {
        tor.x += tor.vx * dt;
        if (tor.x > 8.6) { tor.x = 8.6; tor.vx = -Math.abs(params.windSpeed); }
        if (tor.x < -8.6) { tor.x = -8.6; tor.vx = Math.abs(params.windSpeed); }
        for (var ti = 0; ti < world.actors.length; ti++) {
          var ta = world.actors[ti];
          if (!ta.alive || inShelter(ta)) continue;
          var dx = tor.x - ta.x, adx = Math.abs(dx);
          if (adx < 8.0) ta.vx += Math.sign(dx || 1) * (1 - adx / 8.0) * params.windPull * dt;
          if (adx < tor.r && ta.y < 4.2) bonkActor(world, ta, Math.sign(ta.x - tor.x || tor.vx || 1) * 7.5, 10.0, 'wind');
        }
      }
    } else if (d === 'coconuts') {
      world.spawnAcc -= dt;
      if (world.spawnAcc <= 0 && world.disasterT < DISASTER_DUR - 1.0) {
        world.spawnAcc = params.coconutEvery * (0.85 + world.rng() * 0.3);
        spawnCoconut(world, params);
      }
    }

    if (world.disasterT >= DISASTER_DUR) {
      clearHazards(world);
      world.disasterState = 'calm';
      world.disasterT = 0;
      world.nextDisasterAt = world.t + (DISASTER_EVERY - DISASTER_DUR - DISASTER_WARN);
      world.events.push({ type: 'disasterEnd', disaster: d, wave: world.wave });
    }
  }

  function updateHazards(world, dt) {
    world.lavaY = lerp(world.lavaY, world.lavaTargetY, Math.min(1, dt * 7));
    if (world.quakeShake > 0) world.quakeShake = Math.max(0, world.quakeShake - dt * 1.1);

    for (var mi = world.meteors.length - 1; mi >= 0; mi--) {
      var m = world.meteors[mi];
      m.t += dt;
      if (!m.hit) {
        var prog = clamp(m.t / m.telegraph, 0, 1);
        var fallU = prog < 0.45 ? 0 : (prog - 0.45) / 0.55;
        m.y = lerp(m.ty + 17.0, m.ty + 0.5, fallU * fallU);
        if (m.t >= m.telegraph) {
          m.hit = true; m.y = m.ty + 0.4;
          world.events.push({ type: 'impact', kind: 'meteor', x: m.tx, y: m.ty });
          for (var ai = 0; ai < world.actors.length; ai++) {
            var a = world.actors[ai];
            if (!a.alive) continue;
            var dx = a.x - m.tx, dy = (a.y + 0.5) - (m.ty + 0.5);
            if (Math.hypot(dx, dy) < m.r + ACTOR_R * 0.65) bonkActor(world, a, Math.sign(dx || 1) * 7.0, 8.6, 'meteor');
          }
        }
      } else {
        m.fade += dt;
        if (m.fade > 0.42) world.meteors.splice(mi, 1);
      }
    }

    for (var ci = world.coconuts.length - 1; ci >= 0; ci--) {
      var c = world.coconuts[ci];
      if (c.warnT > 0) { c.warnT -= dt; continue; }
      c.vy -= GRAVITY * dt;
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.rot -= (c.vx * dt) / c.r;
      for (var pi = 0; pi < PLATFORMS.length; pi++) {
        var pl = PLATFORMS[pi];
        if (c.x >= pl.x1 - 0.2 && c.x <= pl.x2 + 0.2 && c.vy <= 0) {
          var surf = pl.y + c.r;
          if (c.y <= surf && c.y >= surf - 0.75) { c.y = surf; c.vy = Math.abs(c.vy) > 4.0 ? Math.abs(c.vy) * 0.42 : 0; }
        }
      }
      for (var ak = 0; ak < world.actors.length; ak++) {
        var a3 = world.actors[ak];
        if (!a3.alive) continue;
        if (Math.hypot(a3.x - c.x, (a3.y + 0.55) - c.y) < c.r + ACTOR_R * 0.68) {
          bonkActor(world, a3, Math.sign(c.vx || 1) * 8.2, 8.6, 'coconuts');
        }
      }
      if (c.x < -12.8 || c.x > 12.8 || c.y < -3.0) world.coconuts.splice(ci, 1);
    }
  }

  /* ---------------------------------------------------------- actor physics */
  function stepActor(world, a, dt, input, speedMult) {
    if (a.invuln > 0) a.invuln = Math.max(0, a.invuln - dt);
    if (a.hurtT > 0) a.hurtT = Math.max(0, a.hurtT - dt);
    if (a.bumpCd > 0) a.bumpCd = Math.max(0, a.bumpCd - dt);
    if (a.dropT > 0) a.dropT = Math.max(0, a.dropT - dt);
    if (a.comboT > 0) { a.comboT -= dt; if (a.comboT <= 0) a.combo = 0; }
    a.squash = lerp(a.squash, 1, Math.min(1, dt * 14));

    var mx = clamp(input.moveX || 0, -1, 1);
    var jumpPressed = !!input.jumpPressed;
    var jumpDown = !!input.jumpDown;
    var downPressed = !!input.downPressed;

    if (a.isHuman) {
      if (Math.abs(mx) > 0.05) { a.walk += Math.abs(mx) * 60 * dt; world.humanMoved = true; }
      if (jumpPressed) { a.walk += 12; world.humanMoved = true; }
    }
    if (mx !== 0) a.facing = mx > 0 ? 1 : -1;

    var targetVx = mx * MOVE_SPEED * (speedMult || 1);
    var accel = a.ground ? (mx !== 0 ? 64 : 46) : (mx !== 0 ? 38 : 8);
    a.vx += clamp(targetVx - a.vx, -accel * dt, accel * dt);
    a.vx = clamp(a.vx, -12.5, 12.5);

    if (a.ground) a.coyote = COYOTE_TIME; else a.coyote = Math.max(0, a.coyote - dt);
    if (jumpPressed) a.jumpBuf = JUMP_BUFFER; else a.jumpBuf = Math.max(0, a.jumpBuf - dt);

    if (downPressed && a.ground && a.platId !== 'ground') {
      a.dropT = 0.24; a.ground = false; a.coyote = 0; a.y -= 0.08; a.vy = -2.4;
    }
    if (a.jumpBuf > 0 && a.coyote > 0) {
      a.vy = JUMP_V; a.ground = false; a.coyote = 0; a.jumpBuf = 0; a.squash = 1.28;
      world.events.push({ type: 'jump', actorId: a.id, isHuman: a.isHuman, x: a.x, y: a.y });
    }
    if (!jumpDown && a.jumpHeld && a.vy > 5.0) a.vy *= 0.6;
    a.jumpHeld = jumpDown;

    var prevY = a.y;
    a.vy = Math.max(-22.0, a.vy - GRAVITY * dt);
    a.x += a.vx * dt; a.y += a.vy * dt;

    var wasGround = a.ground;
    a.ground = false; a.platId = '';
    if (a.vy <= 0) {
      for (var i = 0; i < PLATFORMS.length; i++) {
        var p = PLATFORMS[i];
        if (!p.solid && a.dropT > 0) continue;
        if (a.x + ACTOR_R * 0.65 >= p.x1 && a.x - ACTOR_R * 0.65 <= p.x2) {
          if (prevY >= p.y - 0.14 && a.y <= p.y + 0.03) {
            a.y = p.y; a.vy = 0; a.ground = true; a.platId = p.id;
            if (!wasGround) { a.squash = 0.78; world.events.push({ type: 'land', actorId: a.id, isHuman: a.isHuman, x: a.x, y: a.y }); }
            break;
          }
        }
      }
    }

    // Bouncy Tiki Drum
    if (a.vy <= 0.5 && Math.abs(a.x - DRUM.x) <= DRUM.r && a.y >= DRUM.y - 0.15 && a.y <= DRUM.y + 0.65) {
      a.vy = DRUM_BOUNCE_V; a.ground = false; a.coyote = 0; a.squash = 1.38;
      world.drumBounceT = 0.35;
      world.events.push({ type: 'bounce', actorId: a.id, isHuman: a.isHuman, x: DRUM.x, y: DRUM.y });
    }

    if (a.x < -12.0) a.x = -12.0;
    if (a.x > 12.0) a.x = 12.0;
    if (a.y < SEA_KILL_Y) rescueFromSea(world, a);

    a.sheltered = inShelter(a);
    if (a.ground && Math.abs(a.vx) > 0.6) a.runPhase += Math.abs(a.vx) * dt * 2.1;
    else a.runPhase *= 0.85;

    // Collect Golden Stars & Rainbow Crowns (generous magnetic pickup radius!)
    if (world.phase === 'scramble') {
      for (var ci = 0; ci < world.coins.length; ci++) {
        var c = world.coins[ci];
        if (c.taken) continue;
        var rad = c.kind === 'crown' ? 1.55 : 1.35;
        if (Math.hypot(a.x - c.x, (a.y + 0.65) - c.y) < rad) {
          c.taken = true;
          a.stars += c.val;
          if (c.kind === 'crown') a.crowns += 1;
          a.coins += c.val;
          a.combo = a.comboT > 0 ? a.combo + 1 : 1;
          a.comboT = 2.6;
          a.score += c.val * 10 + (a.combo >= 3 ? 5 : 0);
          world.events.push({ type: c.kind === 'crown' ? 'crown' : 'coin', actorId: a.id, isHuman: a.isHuman, humanIndex: a.humanIndex, x: c.x, y: c.y, val: c.val, combo: a.combo });
        }
      }
    }
  }

  function resolveBumps(world) {
    var list = world.actors;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      for (var j = i + 1; j < list.length; j++) {
        var b = list[j];
        var dx = b.x - a.x, dy = b.y - a.y, adx = Math.abs(dx), ady = Math.abs(dy);
        if (adx < ACTOR_R * 1.95 && ady < ACTOR_H * 0.78) {
          if (dy > 0.45 && b.vy < -1.0) {
            b.vy = 8.6; b.squash = 1.22; a.squash = 0.74;
            if (b.bumpCd <= 0) { b.bumpCd = 0.35; world.events.push({ type: 'bump', x: (a.x + b.x) * 0.5, y: b.y, human: a.isHuman || b.isHuman }); }
            continue;
          }
          if (dy < -0.45 && a.vy < -1.0) {
            a.vy = 8.6; a.squash = 1.22; b.squash = 0.74;
            if (a.bumpCd <= 0) { a.bumpCd = 0.35; world.events.push({ type: 'bump', x: (a.x + b.x) * 0.5, y: a.y, human: a.isHuman || b.isHuman }); }
            continue;
          }
          var dir = dx >= 0 ? 1 : -1, overlap = ACTOR_R * 1.95 - adx;
          a.x -= dir * overlap * 0.45; b.x += dir * overlap * 0.45;
          if (a.bumpCd <= 0 && b.bumpCd <= 0 && Math.abs(a.vx - b.vx) > 2.4) {
            var imp = clamp(Math.abs(a.vx - b.vx) * 0.4, 1.8, 4.4);
            a.vx -= dir * imp; b.vx += dir * imp;
            a.bumpCd = 0.35; b.bumpCd = 0.35;
            world.events.push({ type: 'bump', x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 + 0.5, human: a.isHuman || b.isHuman });
          }
        }
      }
    }
  }

  /* ---------------------------------------------------------- bot & coach AI */
  function planActorAI(world, a, skill) {
    skill = skill == null ? 0.65 : skill;
    var out = { moveX: 0, jumpPressed: false, jumpDown: false, downPressed: false };
    var goalX = a.x, wantHigh = false, urgentJump = false;

    // 1) Avoid active disaster if threatening
    if (world.disasterState !== 'calm') {
      var d = world.disaster;
      if (d === 'flood' && a.y < 2.9) {
        wantHigh = true;
        if (a.x < -4.2) goalX = a.y < 1.5 ? -8.2 : -5.8;
        else if (a.x < 1.5) goalX = a.y < 1.5 ? -2.6 : 0.0;
        else goalX = a.y < 1.5 ? 2.75 : 6.8;
        if (a.ground && Math.abs(goalX - a.x) < 2.0) urgentJump = true;
      } else if (d === 'wind' && world.tornado && Math.abs(a.x - world.tornado.x) < 3.6 && !inShelter(a)) {
        goalX = Math.abs(a.x) < 4.5 ? 0.0 : clamp(a.x + Math.sign(a.x - world.tornado.x || 1) * 4.0, -8.5, 8.5);
        if (Math.abs(a.x - world.tornado.x) < 2.4 && a.ground) urgentJump = true;
      } else if (d === 'coconuts') {
        for (var ci = 0; ci < world.coconuts.length; ci++) {
          var cc = world.coconuts[ci];
          if (cc.warnT > 0.2) continue;
          if (Math.abs(cc.x - a.x) < 2.6 && Math.abs(cc.y - (a.y + 0.8)) < 1.6 && a.ground) urgentJump = true;
        }
      } else if (d === 'meteor') {
        for (var mi = 0; mi < world.meteors.length; mi++) {
          var m = world.meteors[mi];
          if (!m.hit && Math.abs(a.x - m.tx) < 2.0 && Math.abs(a.y - m.ty) < 2.0) {
            goalX = clamp(a.x + Math.sign(a.x - m.tx || 1) * 3.5, -8.5, 8.5);
          }
        }
      }
    }

    // 2) Actively scramble for the best nearby Rainbow Crown or Golden Star!
    if (!wantHigh && goalX === a.x) {
      var best = null, bestScore = -1e9;
      for (var k = 0; k < world.coins.length; k++) {
        var c = world.coins[k];
        if (c.taken) continue;
        var dist = Math.abs(c.x - a.x) + Math.abs(c.targetY - a.y) * 1.4;
        var sc = (c.kind === 'crown' ? 14 : 4) - dist;
        if (sc > bestScore) { bestScore = sc; best = c; }
      }
      if (best) {
        goalX = best.x;
        if (best.targetY > a.y + 1.0 && a.ground) {
          // Use Tiki Drum or crates to climb toward high treasures
          if (best.targetY > 3.2 && a.y < 1.5 && Math.abs(a.x - DRUM.x) < 4.0) goalX = DRUM.x;
          else if (Math.abs(best.x - a.x) < 2.5) urgentJump = true;
        }
        if (best.targetY < a.y - 1.2 && a.ground && a.platId !== 'ground') out.downPressed = true;
      } else {
        goalX = clamp(a.x + Math.sin(world.t * 1.5 + a.slot * 2.1) * 2.5, -8.2, 8.2);
      }
    }

    if (a.x < -8.6) goalX = Math.max(goalX, -6.5);
    if (a.x > 8.6) goalX = Math.min(goalX, 6.5);
    var diff = goalX - a.x;
    if (Math.abs(diff) > 0.25) out.moveX = Math.sign(diff);
    if (urgentJump && (skill >= 0.92 || world.rng() < 0.35 + skill * 0.65)) {
      out.jumpPressed = true; out.jumpDown = true;
    }
    return out;
  }

  /* ---------------------------------------------------------- match evaluation */
  function buildResult(world) {
    var p1 = world.actors[0];
    var p2 = world.duo ? world.actors[1] : null;
    var ranked = world.actors.slice().sort(function (a, b) { return b.stars - a.stars || b.score - a.score; });
    var p1Rank = ranked.indexOf(p1) + 1;
    var bestStars = p2 ? Math.max(p1.stars, p2.stars) : p1.stars;
    var totalCoins = p2 ? (p1.stars + p2.stars) : p1.stars;
    var topScore = p2 ? Math.max(p1.score, p2.score) : p1.score;

    var stars = 0, won = false, bonusCoins = 0;
    if (world.humanMoved) {
      if (p1Rank === 1 || (p2 && ranked[0] === p2)) stars = 3;
      else if (p1Rank === 2 || bestStars >= 10) stars = 2;
      else if (bestStars >= 3) stars = 1;
      won = stars >= 1;
      bonusCoins = stars * 10 + (p1Rank === 1 ? 15 : 0);
    }
    var earnedCoins = world.humanMoved ? (totalCoins * 2 + bonusCoins) : 0;
    var ddaOutcome = !world.humanMoved ? 0 : clamp((p1Rank === 1 ? 0.95 : p1Rank === 2 ? 0.68 : p1Rank === 3 ? 0.42 : 0.2), 0, 1);
    var winner = null;
    if (world.duo && p2) {
      winner = p1.stars > p2.stars ? 'p1' : p2.stars > p1.stars ? 'p2' : (p1.score > p2.score ? 'p1' : p2.score > p1.score ? 'p2' : 'tie');
    }
    return {
      won: won, stars: stars, rank: p1Rank,
      p1Stars: p1.stars, p2Stars: p2 ? p2.stars : 0,
      topBotStars: ranked.filter(function (a) { return !a.isHuman; })[0] ? ranked.filter(function (a) { return !a.isHuman; })[0].stars : 0,
      score: world.humanMoved ? topScore : 0,
      coins: earnedCoins,
      humanMoved: world.humanMoved, ddaOutcome: ddaOutcome,
      duo: world.duo, winner: winner
    };
  }

  /* ---------------------------------------------------------- main step */
  function step(world, dt, inputs) {
    world.events.length = 0;
    if (world.finished) return world.events;
    dt = clamp(dt || 1 / 60, 0, 0.05);
    world.frames++;
    if (world.drumBounceT > 0) world.drumBounceT = Math.max(0, world.drumBounceT - dt);

    if (world.phase === 'ready') {
      // Waiting silently on the live island until first move: zero bot stealing, zero hazards, zero sound!
      for (var r0 = 0; r0 < world.actors.length; r0++) {
        world.actors[r0].squash = lerp(world.actors[r0].squash, 1, Math.min(1, dt * 10));
      }
      return world.events;
    }

    world.t += dt;
    world.timeLeft = Math.max(0, world.matchTime - world.t);
    if (!world.fever && world.timeLeft <= 10.0) {
      world.fever = true;
      world.events.push({ type: 'fever' });
    }

    var params = difficultyParams(world.tier, world.level);
    for (var i = 0; i < world.actors.length; i++) {
      var a = world.actors[i];
      var inp = a.isHuman
        ? ((inputs && inputs[a.humanIndex]) || { moveX: 0, jumpPressed: false, jumpDown: false, downPressed: false })
        : planActorAI(world, a, params.botSkill);
      stepActor(world, a, dt, inp, a.isHuman ? 1.0 : params.botSpeed);
    }
    resolveBumps(world);
    updateTreasures(world, dt);
    stepDisasterCycle(world, dt, params);
    updateHazards(world, dt);

    if (world.timeLeft <= 0) {
      clearHazards(world);
      world.phase = 'over';
      world.finished = true;
      world.result = buildResult(world);
      world.events.push({ type: 'matchEnd', result: world.result });
    }
    return world.events;
  }

  return {
    SAVE_VERSION: SAVE_VERSION,
    MATCH_TIME: MATCH_TIME,
    DISASTER_EVERY: DISASTER_EVERY,
    DISASTER_WARN: DISASTER_WARN,
    DISASTER_DUR: DISASTER_DUR,
    GROUND_Y: GROUND_Y,
    ISLAND_MIN_X: ISLAND_MIN_X,
    ISLAND_MAX_X: ISLAND_MAX_X,
    PLATFORMS: PLATFORMS,
    SHELTER: SHELTER,
    DRUM: DRUM,
    DISASTERS: DISASTERS,
    DISASTER_MAP: DISASTER_MAP,
    COLORS: COLORS,
    HATS: HATS,
    defaultSave: defaultSave,
    loadSave: loadSave,
    buyOrEquip: buyOrEquip,
    difficultyParams: difficultyParams,
    inShelter: inShelter,
    create: create,
    launch: launch,
    step: step,
    planCoach: planActorAI
  };
});

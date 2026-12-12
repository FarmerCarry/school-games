/* Paint Tanks — Mouse-Steer Paint Bumper Tanks (دبابات الألوان).
 * Pure deterministic simulation engine: wide toy-block arenas, destructible paint crates,
 * explosive paint barrels, boost pads, 1-ricochet safe paint shots, 1P Mouse-Steer + Keyboard
 * and 2P Local Duel. Pure Node-testable simulation with zero DOM or telemetry calls.
 * Exposes window.TS_ENGINE. */
(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var W = 1280, H = 720;
  var AX = 80, AY = 88, AW = 1120, AH = 560; // wide open toy arena inside 1280x720
  var TANK_R = 20, BALL_R = 10, GIANT_R = 17;
  var CRATE_HALF = 24, BARREL_R = 18, PAD_R = 24;
  var TANK_SPEED = 228, BALL_SPEED = 410, GIANT_SPEED = 320;
  var FIRE_CD = 0.28, MAX_BALLS = 4;
  var TARGET_SPLATS = 3;

  var BOT_NAMES = ['كعكة', 'فلفول', 'زلزول', 'سكّر', 'دبدوب', 'برقوق', 'شمشم', 'نمنم', 'فستق'];

  var STAGES = [
    {
      id: 'stage1', name: 'ساحة الألعاب', themeIdx: 0, target: TARGET_SPLATS, guide: true,
      playerHp: 2, maxBounces: 1, selfDamage: false,
      bots: [{ name: 'كعكة', hat: 1, slot: 1, skill: 0.25 }],
      blocks: [
        { x: 380, y: 196, w: 96, h: 96 },
        { x: 804, y: 196, w: 96, h: 96 },
        { x: 380, y: 444, w: 96, h: 96 },
        { x: 804, y: 444, w: 96, h: 96 }
      ],
      crates: [
        { x: 640, y: 274 }, { x: 640, y: 462 }, { x: 526, y: 368 }, { x: 754, y: 368 }
      ],
      barrels: [{ x: 640, y: 368 }, { x: 640, y: 162 }],
      pads: [{ x: 428, y: 368 }, { x: 852, y: 368 }]
    },
    {
      id: 'stage2', name: 'أرض الحلوى', themeIdx: 1, target: TARGET_SPLATS, guide: true,
      playerHp: 2, maxBounces: 1, selfDamage: false,
      bots: [{ name: 'فلفول', hat: 2, slot: 1, skill: 0.42 }],
      blocks: [
        { x: 590, y: 184, w: 100, h: 72 },
        { x: 590, y: 480, w: 100, h: 72 },
        { x: 350, y: 320, w: 72, h: 96 },
        { x: 858, y: 320, w: 72, h: 96 }
      ],
      crates: [
        { x: 510, y: 288 }, { x: 770, y: 288 }, { x: 510, y: 448 }, { x: 770, y: 448 }
      ],
      barrels: [{ x: 640, y: 368 }, { x: 430, y: 174 }, { x: 850, y: 562 }],
      pads: [{ x: 640, y: 292 }, { x: 640, y: 444 }]
    },
    {
      id: 'stage3', name: 'شاطئ الرمال', themeIdx: 2, target: TARGET_SPLATS, guide: true,
      playerHp: 2, maxBounces: 1, selfDamage: false,
      bots: [
        { name: 'زلزول', hat: 6, slot: 1, skill: 0.45 },
        { name: 'سكّر', hat: 3, slot: 2, skill: 0.35 }
      ],
      blocks: [
        { x: 430, y: 224, w: 130, h: 52 },
        { x: 720, y: 224, w: 130, h: 52 },
        { x: 430, y: 460, w: 130, h: 52 },
        { x: 720, y: 460, w: 130, h: 52 }
      ],
      crates: [
        { x: 640, y: 250 }, { x: 640, y: 486 }, { x: 360, y: 368 }, { x: 920, y: 368 }
      ],
      barrels: [{ x: 640, y: 368 }, { x: 495, y: 368 }, { x: 785, y: 368 }],
      pads: [{ x: 290, y: 210 }, { x: 990, y: 526 }]
    },
    {
      id: 'stage4', name: 'مصنع الشوكولاتة', themeIdx: 3, target: TARGET_SPLATS, guide: false,
      playerHp: 1, maxBounces: 1, selfDamage: false,
      bots: [
        { name: 'دبدوب', hat: 7, slot: 1, skill: 0.58 },
        { name: 'برقوق', hat: 5, slot: 2, skill: 0.52 }
      ],
      blocks: [
        { x: 590, y: 318, w: 100, h: 100 },
        { x: 320, y: 176, w: 84, h: 84 },
        { x: 876, y: 176, w: 84, h: 84 },
        { x: 320, y: 476, w: 84, h: 84 },
        { x: 876, y: 476, w: 84, h: 84 }
      ],
      crates: [
        { x: 476, y: 264 }, { x: 804, y: 264 }, { x: 476, y: 472 }, { x: 804, y: 472 }, { x: 640, y: 164 }
      ],
      barrels: [{ x: 476, y: 368 }, { x: 804, y: 368 }],
      pads: [{ x: 640, y: 244 }, { x: 640, y: 492 }]
    },
    {
      id: 'stage5', name: 'مختبر الألوان', themeIdx: 4, target: TARGET_SPLATS, guide: false,
      playerHp: 1, maxBounces: 2, selfDamage: false,
      bots: [
        { name: 'شمشم', hat: 8, slot: 1, skill: 0.72 },
        { name: 'نمنم', hat: 9, slot: 2, skill: 0.65 }
      ],
      blocks: [
        { x: 420, y: 204, w: 68, h: 140 },
        { x: 792, y: 392, w: 68, h: 140 },
        { x: 720, y: 204, w: 140, h: 68 },
        { x: 420, y: 464, w: 140, h: 68 }
      ],
      crates: [
        { x: 640, y: 368 }, { x: 560, y: 290 }, { x: 720, y: 446 }, { x: 300, y: 368 }, { x: 980, y: 368 }
      ],
      barrels: [{ x: 640, y: 200 }, { x: 640, y: 536 }],
      pads: [{ x: 550, y: 368 }, { x: 730, y: 368 }]
    },
    {
      id: 'stage6', name: 'نهائي البطولة', themeIdx: 5, target: TARGET_SPLATS, guide: false,
      playerHp: 1, maxBounces: 2, selfDamage: false,
      bots: [
        { name: 'فستق', hat: 4, slot: 1, skill: 0.78 },
        { name: 'زلزول', hat: 6, slot: 2, skill: 0.72 },
        { name: 'دبدوب', hat: 7, slot: 3, skill: 0.68 }
      ],
      blocks: [
        { x: 360, y: 204, w: 92, h: 92 },
        { x: 828, y: 204, w: 92, h: 92 },
        { x: 360, y: 440, w: 92, h: 92 },
        { x: 828, y: 440, w: 92, h: 92 },
        { x: 598, y: 326, w: 84, h: 84 }
      ],
      crates: [
        { x: 510, y: 368 }, { x: 770, y: 368 }, { x: 640, y: 210 }, { x: 640, y: 526 }
      ],
      barrels: [{ x: 510, y: 240 }, { x: 770, y: 496 }],
      pads: [{ x: 510, y: 496 }, { x: 770, y: 240 }]
    }
  ];

  var DUO_ARENA = {
    id: 'duo', name: 'مبارزة لاعبين', themeIdx: 0, target: TARGET_SPLATS, guide: true,
    playerHp: 1, maxBounces: 1, selfDamage: false,
    bots: [],
    blocks: [
      { x: 430, y: 206, w: 88, h: 88 },
      { x: 762, y: 206, w: 88, h: 88 },
      { x: 430, y: 442, w: 88, h: 88 },
      { x: 762, y: 442, w: 88, h: 88 }
    ],
    crates: [
      { x: 640, y: 268 }, { x: 640, y: 468 }, { x: 550, y: 368 }, { x: 730, y: 368 }
    ],
    barrels: [{ x: 640, y: 368 }],
    pads: [{ x: 310, y: 368 }, { x: 970, y: 368 }]
  };

  var SPAWNS = [
    { x: 185, y: 368, a: 0 },
    { x: 1095, y: 368, a: Math.PI },
    { x: 1085, y: 176, a: Math.PI * 0.85 },
    { x: 1085, y: 560, a: -Math.PI * 0.85 }
  ];

  var POWER_IDS = ['triple', 'giant', 'speed', 'shield'];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function angDiff(a, b) {
    var d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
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

  function create(opts) {
    opts = opts || {};
    var duo = !!opts.duo;
    var stageIdx = clamp((opts.stageIdx | 0), 0, STAGES.length - 1);
    var def = duo ? DUO_ARENA : STAGES[stageIdx];
    var rng = makeRng(opts.rng);
    var dda = opts.dda || {};

    var cfg = {
      botFireInterval: clamp(dda.botFireInterval != null ? dda.botFireInterval : 1.55, 0.55, 3.0),
      botAimSpread: clamp(dda.botAimSpread != null ? dda.botAimSpread : 0.18, 0.03, 0.48),
      botSpeed: clamp(dda.botSpeed != null ? dda.botSpeed : 0.78, 0.5, 1.05),
      botDodge: clamp(dda.botDodge != null ? dda.botDodge : 0.22, 0, 0.7)
    };

    var st = {
      duo: duo,
      stageIdx: stageIdx,
      stage: def,
      id: def.id,
      themeIdx: opts.themeIdx != null ? opts.themeIdx : def.themeIdx,
      target: opts.target || def.target,
      guide: opts.guide != null ? !!opts.guide : !!def.guide,
      maxBounces: opts.maxBounces != null ? opts.maxBounces : def.maxBounces,
      selfDamage: opts.selfDamage != null ? !!opts.selfDamage : !!def.selfDamage,
      roundActive: !!opts.roundActive,
      t: 0,
      over: false,
      winner: null,
      won: false,
      stars: 0,
      coins: 0,
      rng: rng,
      cfg: cfg,
      arena: { x: AX, y: AY, w: AW, h: AH },
      blocks: def.blocks.map(function (b) { return { x: b.x, y: b.y, w: b.w, h: b.h }; }),
      crates: def.crates.map(function (c, i) {
        return { id: i + 1, x: c.x, y: c.y, half: CRATE_HALF, alive: true, power: POWER_IDS[i % POWER_IDS.length], hitT: 0 };
      }),
      barrels: def.barrels.map(function (b, i) {
        return { id: i + 1, x: b.x, y: b.y, r: BARREL_R, alive: true, respawnT: 0 };
      }),
      pads: def.pads.map(function (p, i) {
        return { id: i + 1, x: p.x, y: p.y, r: PAD_R, cd: 0 };
      }),
      pickups: [],
      balls: [],
      tanks: [],
      events: [],
      nextId: 1
    };

    var equips = opts.equip || [{ hat: 0, splat: 0 }, { hat: 0, splat: 0 }];
    var p1Hp = duo ? 1 : (opts.playerHp != null ? opts.playerHp : def.playerHp);

    // P1 (Green) always spawns on open left pad (185, 368) with wide open space to the right!
    st.tanks.push(makeTank(st, {
      slot: 0, name: duo ? 'الأخضر' : 'أنت', human: true, ctrl: 0,
      hat: (equips[0] && equips[0].hat) || 0, splat: (equips[0] && equips[0].splat) || 0,
      hp: p1Hp, spawn: SPAWNS[0]
    }));

    if (duo) {
      st.tanks.push(makeTank(st, {
        slot: 1, name: 'الأحمر', human: true, ctrl: 1,
        hat: (equips[1] && equips[1].hat) || 0, splat: (equips[1] && equips[1].splat) || 0,
        hp: 1, spawn: SPAWNS[1]
      }));
    } else if (!opts.noBots) {
      for (var i = 0; i < def.bots.length; i++) {
        var bd = def.bots[i];
        st.tanks.push(makeTank(st, {
          slot: bd.slot, name: bd.name, human: false, botSkill: bd.skill,
          hat: bd.hat || 0, splat: i % 3,
          hp: 1, spawn: SPAWNS[i + 1] || SPAWNS[1]
        }));
      }
    }

    return st;
  }

  function makeTank(st, o) {
    return {
      id: st.nextId++,
      slot: o.slot,
      name: o.name,
      human: !!o.human,
      ctrl: o.ctrl || 0,
      hat: o.hat || 0,
      splat: o.splat || 0,
      botSkill: o.botSkill || 0,
      x: o.spawn.x, y: o.spawn.y,
      a: o.spawn.a, bodyA: o.spawn.a,
      spawnX: o.spawn.x, spawnY: o.spawn.y, spawnA: o.spawn.a,
      alive: true,
      respawnT: 0,
      deadT: 0,
      hp: o.hp || 1,
      maxHp: o.hp || 1,
      invuln: 0,
      cool: 0,
      activeBalls: 0,
      score: 0,
      splatsMade: 0,
      weapon: null,
      ammo: 0,
      speedT: 0,
      shieldT: 0,
      recoil: 0,
      sq: 0,
      tread: 0,
      muzzle: 0,
      flash: 0,
      blink: 0,
      blinkT: 1.4 + st.rng() * 2.8,
      boingCd: 0,
      aiT: 0.4 + st.rng() * 0.4,
      aiFireCd: 1.0 + st.rng() * 0.8,
      aiDirX: 0, aiDirY: 0,
      aiStrafe: st.rng() < 0.5 ? 1 : -1
    };
  }

  /* ------------------------------------------------------------ collision & raycast */
  function collideCircleRect(cx, cy, r, rx, ry, rw, rh) {
    var px = clamp(cx, rx, rx + rw), py = clamp(cy, ry, ry + rh);
    var dx = cx - px, dy = cy - py, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    if (d2 > 1e-6) {
      var d = Math.sqrt(d2);
      return { x: px + (dx / d) * r, y: py + (dy / d) * r, nx: dx / d, ny: dy / d };
    }
    // Center inside rect
    var l = cx - rx, rr = rx + rw - cx, t = cy - ry, b = ry + rh - cy;
    var m = Math.min(l, rr, t, b);
    if (m === l) return { x: rx - r, y: cy, nx: -1, ny: 0 };
    if (m === rr) return { x: rx + rw + r, y: cy, nx: 1, ny: 0 };
    if (m === t) return { x: cx, y: ry - r, nx: 0, ny: -1 };
    return { x: cx, y: ry + rh + r, nx: 0, ny: 1 };
  }

  function resolveTank(st, t) {
    var a = st.arena;
    for (var pass = 0; pass < 2; pass++) {
      // Solid toy blocks
      for (var i = 0; i < st.blocks.length; i++) {
        var b = st.blocks[i];
        var h = collideCircleRect(t.x, t.y, TANK_R, b.x, b.y, b.w, b.h);
        if (h) { t.x = h.x; t.y = h.y; }
      }
      // Intact destructible crates
      for (var c = 0; c < st.crates.length; c++) {
        var cr = st.crates[c];
        if (!cr.alive) continue;
        var hc = collideCircleRect(t.x, t.y, TANK_R, cr.x - cr.half, cr.y - cr.half, cr.half * 2, cr.half * 2);
        if (hc) { t.x = hc.x; t.y = hc.y; }
      }
      // Intact paint barrels
      for (var bi = 0; bi < st.barrels.length; bi++) {
        var br = st.barrels[bi];
        if (!br.alive) continue;
        var dx = t.x - br.x, dy = t.y - br.y, d = Math.hypot(dx, dy);
        var minD = TANK_R + br.r;
        if (d < minD && d > 0.001) {
          t.x = br.x + (dx / d) * minD;
          t.y = br.y + (dy / d) * minD;
        }
      }
      t.x = clamp(t.x, a.x + TANK_R, a.x + a.w - TANK_R);
      t.y = clamp(t.y, a.y + TANK_R, a.y + a.h - TANK_R);
    }
  }

  // Raycast for aim guide & bot line-of-sight against arena walls + solid blocks + intact crates
  function raycast(st, x, y, ux, uy, r, maxLen) {
    var a = st.arena;
    var best = maxLen, nx = 0, ny = 0, hit = false;
    function testSlab(x1, y1, x2, y2) {
      var inx = ux !== 0 ? 1 / ux : 1e9, iny = uy !== 0 ? 1 / uy : 1e9;
      var tx1 = (x1 - x) * inx, tx2 = (x2 - x) * inx;
      var ty1 = (y1 - y) * iny, ty2 = (y2 - y) * iny;
      var tmin = Math.max(Math.min(tx1, tx2), Math.min(ty1, ty2));
      var tmax = Math.min(Math.max(tx1, tx2), Math.max(ty1, ty2));
      if (tmax < tmin || tmin < 0.5 || tmin >= best) return;
      best = tmin; hit = true;
      if (Math.min(tx1, tx2) > Math.min(ty1, ty2)) { nx = ux > 0 ? -1 : 1; ny = 0; }
      else { nx = 0; ny = uy > 0 ? -1 : 1; }
    }
    // Outer arena boundary planes
    if (ux < -1e-6) { var tl = (a.x + r - x) / ux; if (tl > 0.5 && tl < best) { best = tl; nx = 1; ny = 0; hit = true; } }
    if (ux > 1e-6) { var tr = (a.x + a.w - r - x) / ux; if (tr > 0.5 && tr < best) { best = tr; nx = -1; ny = 0; hit = true; } }
    if (uy < -1e-6) { var tt = (a.y + r - y) / uy; if (tt > 0.5 && tt < best) { best = tt; nx = 0; ny = 1; hit = true; } }
    if (uy > 1e-6) { var tb = (a.y + a.h - r - x * 0 - y) / uy; if (tb > 0.5 && tb < best) { best = tb; nx = 0; ny = -1; hit = true; } }

    for (var i = 0; i < st.blocks.length; i++) {
      var b = st.blocks[i];
      testSlab(b.x - r, b.y - r, b.x + b.w + r, b.y + b.h + r);
    }
    for (var c = 0; c < st.crates.length; c++) {
      var cr = st.crates[c];
      if (cr.alive) testSlab(cr.x - cr.half - r, cr.y - cr.half - r, cr.x + cr.half + r, cr.y + cr.half + r);
    }
    return hit ? { t: best, nx: nx, ny: ny } : null;
  }

  function traceAim(st, tank, maxLen, bounces) {
    var x = tank.x + Math.cos(tank.a) * 28, y = tank.y + Math.sin(tank.a) * 28;
    var ux = Math.cos(tank.a), uy = Math.sin(tank.a);
    var left = maxLen || 360, bLeft = bounces != null ? bounces : 1;
    var pts = [x, y];
    while (left > 0) {
      var h = raycast(st, x, y, ux, uy, BALL_R, left);
      var seg = h ? h.t : left;
      x += ux * seg; y += uy * seg;
      pts.push(x, y);
      left -= seg;
      if (!h || bLeft <= 0) break;
      bLeft--;
      var dot = ux * h.nx + uy * h.ny;
      ux -= 2 * dot * h.nx; uy -= 2 * dot * h.ny;
      x += h.nx * 0.5; y += h.ny * 0.5;
    }
    return pts;
  }

  function fireTank(st, t) {
    if (!t.alive || t.cool > 0) return false;
    var maxB = t.human ? MAX_BALLS : 2;
    if (t.activeBalls >= maxB && t.weapon !== 'giant') return false;
    t.cool = t.human ? FIRE_CD : st.cfg.botFireInterval * (1.12 - t.botSkill * 0.35);
    t.recoil = 1.0; t.sq = 0.72; t.muzzle = 1.0;

    var angles = [0], giant = false;
    if (t.weapon === 'triple') angles = [-0.24, 0, 0.24];
    else if (t.weapon === 'giant') giant = true;
    if (t.weapon) { t.ammo--; if (t.ammo <= 0) t.weapon = null; }

    var sp = giant ? GIANT_SPEED : BALL_SPEED;
    var br = giant ? GIANT_R : BALL_R;
    for (var i = 0; i < angles.length; i++) {
      var ang = t.a + angles[i];
      var bx = t.x + Math.cos(ang) * 29, by = t.y + Math.sin(ang) * 29;
      st.balls.push({
        id: st.nextId++,
        owner: t,
        slot: t.slot,
        x: bx, y: by,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        r: br,
        giant: giant,
        bounces: 0,
        maxBounces: st.maxBounces,
        age: 0,
        life: 3.4,
        sq: 0,
        dead: false
      });
      t.activeBalls++;
    }
    st.events.push({ type: 'fire', slot: t.slot, human: t.human, x: t.x + Math.cos(t.a) * 28, y: t.y + Math.sin(t.a) * 28, giant: giant });
    return true;
  }

  function destroyCrate(st, cr, hitterSlot) {
    if (!cr.alive) return;
    cr.alive = false;
    st.events.push({ type: 'cratePop', x: cr.x, y: cr.y, slot: hitterSlot, power: cr.power });
    // Drop a glowing collectible power-up!
    st.pickups.push({
      id: st.nextId++,
      x: cr.x, y: cr.y,
      power: cr.power,
      born: st.t,
      life: 14,
      dead: false
    });
  }

  function explodeBarrel(st, br, attacker) {
    if (!br.alive) return;
    br.alive = false;
    br.respawnT = 9.0;
    var slot = attacker ? attacker.slot : 0;
    st.events.push({ type: 'barrelBoom', x: br.x, y: br.y, slot: slot });
    var blastR = 128;
    // Splash damage nearby tanks (never self-splat if selfDamage === false!)
    for (var i = 0; i < st.tanks.length; i++) {
      var tk = st.tanks[i];
      if (!tk.alive) continue;
      if (!st.selfDamage && tk === attacker) continue;
      if (Math.hypot(tk.x - br.x, tk.y - br.y) < blastR + TANK_R) {
        damageTank(st, tk, attacker, br.x, br.y);
      }
    }
    // Pop nearby crates too!
    for (var c = 0; c < st.crates.length; c++) {
      var cr = st.crates[c];
      if (cr.alive && Math.hypot(cr.x - br.x, cr.y - br.y) < blastR + CRATE_HALF) {
        destroyCrate(st, cr, slot);
      }
    }
  }

  function pickRespawn(st, tank) {
    var best = SPAWNS[0], bestD = -1;
    for (var i = 0; i < SPAWNS.length; i++) {
      var sp = SPAWNS[i], minD = 1e9;
      for (var j = 0; j < st.tanks.length; j++) {
        var o = st.tanks[j];
        if (o === tank || !o.alive) continue;
        var d = Math.hypot(o.x - sp.x, o.y - sp.y);
        if (d < minD) minD = d;
      }
      if (minD > bestD) { bestD = minD; best = sp; }
    }
    return best;
  }

  function finishMatch(st, winner) {
    if (st.over) return;
    st.over = true;
    st.winner = winner;
    var p1 = st.tanks[0];
    st.won = !!(winner && winner === p1);
    if (!st.duo && st.won) {
      var maxBot = 0;
      for (var i = 1; i < st.tanks.length; i++) maxBot = Math.max(maxBot, st.tanks[i].score);
      st.stars = maxBot === 0 ? 3 : maxBot === 1 ? 2 : 1;
      st.coins += 25 + st.stars * 5;
    } else {
      st.stars = 0;
      st.coins += 8;
    }
    st.events.push({ type: 'matchEnd', winner: winner, won: st.won, stars: st.stars, coins: st.coins });
  }

  function damageTank(st, victim, attacker, hitX, hitY) {
    if (!victim.alive || victim.invuln > 0) return false;
    if (victim.shieldT > 0) {
      victim.shieldT = 0;
      victim.invuln = 1.0;
      victim.flash = 0.8;
      st.events.push({ type: 'shieldPop', x: victim.x, y: victim.y, slot: victim.slot });
      return false;
    }
    if (victim.hp > 1) {
      victim.hp--;
      victim.invuln = 1.1;
      victim.flash = 0.9;
      st.events.push({ type: 'armorHit', x: victim.x, y: victim.y, slot: victim.slot, hp: victim.hp });
      return false;
    }
    // SPLAT!
    victim.alive = false;
    victim.deadT = 0;
    victim.respawnT = 0.85;
    var scorer = attacker && attacker !== victim ? attacker : null;
    if (scorer) {
      scorer.score++;
      scorer.splatsMade++;
      if (scorer.human) st.coins += 5;
    } else {
      // Self-splat (only if selfDamage enabled): award point to rival
      for (var j = 0; j < st.tanks.length; j++) {
        if (st.tanks[j] !== victim) { st.tanks[j].score++; scorer = st.tanks[j]; break; }
      }
    }
    st.events.push({
      type: 'splat',
      victimSlot: victim.slot,
      victimHuman: victim.human,
      attackerSlot: scorer ? scorer.slot : victim.slot,
      attackerHuman: scorer ? scorer.human : false,
      x: victim.x, y: victim.y,
      hitX: hitX != null ? hitX : victim.x,
      hitY: hitY != null ? hitY : victim.y,
      score: scorer ? scorer.score : 0
    });

    if (scorer && scorer.score >= st.target) {
      finishMatch(st, scorer);
    }
    return true;
  }

  function thinkBot(st, b, dt) {
    var out = { mx: 0, my: 0, aimA: b.a, fire: false };
    if (!st.roundActive) return out;
    b.aiT -= dt;
    b.aiFireCd -= dt;

    // Pick nearest live target
    var target = null, bestD = 1e9;
    for (var i = 0; i < st.tanks.length; i++) {
      var o = st.tanks[i];
      if (o === b || !o.alive) continue;
      var d = Math.hypot(o.x - b.x, o.y - b.y);
      if (d < bestD) { bestD = d; target = o; }
    }
    if (!target) return out;

    // Gentle dodge if incoming enemy ball heads toward bot
    if (st.cfg.botDodge > 0) {
      for (var bi = 0; bi < st.balls.length; bi++) {
        var bl = st.balls[bi];
        if (bl.owner === b) continue;
        var db = Math.hypot(bl.x - b.x, bl.y - b.y);
        if (db < 180) {
          var toBot = Math.atan2(b.y - bl.y, b.x - bl.x);
          var ballA = Math.atan2(bl.vy, bl.vx);
          if (Math.abs(angDiff(ballA, toBot)) < 0.35 && st.rng() < st.cfg.botDodge + 0.15) {
            out.mx = -Math.sin(ballA) * b.aiStrafe;
            out.my = Math.cos(ballA) * b.aiStrafe;
            out.aimA = Math.atan2(target.y - b.y, target.x - b.x);
            return out;
          }
        }
      }
    }

    var dx = target.x - b.x, dy = target.y - b.y, dist = Math.hypot(dx, dy) || 1;
    var toT = Math.atan2(dy, dx);
    out.aimA = toT;

    if (b.aiT <= 0) {
      b.aiT = 0.55 + st.rng() * 0.65;
      if (st.rng() < 0.35) b.aiStrafe = -b.aiStrafe;
      // Preferred ring ~240..360px around target + slight strafe
      var radial = dist > 340 ? 1 : (dist < 180 ? -0.7 : 0.15);
      var ux = dx / dist, uy = dy / dist;
      b.aiDirX = ux * radial - uy * 0.72 * b.aiStrafe;
      b.aiDirY = uy * radial + ux * 0.72 * b.aiStrafe;
      var len = Math.hypot(b.aiDirX, b.aiDirY) || 1;
      b.aiDirX /= len; b.aiDirY /= len;
    }

    out.mx = b.aiDirX * st.cfg.botSpeed * (0.78 + b.botSkill * 0.28);
    out.my = b.aiDirY * st.cfg.botSpeed * (0.78 + b.botSkill * 0.28);

    // Check clear line of sight to fire!
    if (b.aiFireCd <= 0 && b.cool <= 0 && dist < 760) {
      var ray = raycast(st, b.x, b.y, dx / dist, dy / dist, BALL_R, dist);
      if (!ray || ray.t > dist - TANK_R * 1.4) {
        var spread = st.cfg.botAimSpread * (1.2 - b.botSkill * 0.45);
        out.aimA = toT + (st.rng() - 0.5) * 2 * spread;
        out.fire = true;
        b.aiFireCd = st.cfg.botFireInterval * (0.85 + st.rng() * 0.45);
      }
    }
    return out;
  }

  function step(st, dt, inputs) {
    st.events.length = 0;
    if (st.over) return st.events;
    dt = clamp(dt, 0, 0.05);
    st.t += dt;
    inputs = inputs || {};

    // Respawn barrels & tick pads
    for (var bi = 0; bi < st.barrels.length; bi++) {
      var br = st.barrels[bi];
      if (!br.alive && br.respawnT > 0) {
        br.respawnT -= dt;
        if (br.respawnT <= 0) { br.alive = true; st.events.push({ type: 'barrelSpawn', x: br.x, y: br.y }); }
      }
    }
    for (var pi = 0; pi < st.pads.length; pi++) {
      if (st.pads[pi].cd > 0) st.pads[pi].cd = Math.max(0, st.pads[pi].cd - dt);
    }

    // Update tanks
    for (var i = 0; i < st.tanks.length; i++) {
      var t = st.tanks[i];
      t.recoil = Math.max(0, t.recoil - dt * 6.5);
      t.sq = Math.max(0, t.sq - dt * 4.5);
      t.muzzle = Math.max(0, t.muzzle - dt * 9);
      t.flash = Math.max(0, t.flash - dt * 3.8);
      if (t.invuln > 0) t.invuln = Math.max(0, t.invuln - dt);
      if (t.cool > 0) t.cool = Math.max(0, t.cool - dt);
      if (t.speedT > 0) t.speedT = Math.max(0, t.speedT - dt);
      if (t.shieldT > 0) t.shieldT = Math.max(0, t.shieldT - dt);
      if (t.boingCd > 0) t.boingCd = Math.max(0, t.boingCd - dt);
      t.blinkT -= dt;
      if (t.blinkT < 0) { t.blink = 0.12; t.blinkT = 2.0 + st.rng() * 3.5; }
      t.blink = Math.max(0, t.blink - dt);

      if (!t.alive) {
        t.deadT = Math.min(1, t.deadT + dt * 2.5);
        t.respawnT -= dt;
        if (t.respawnT <= 0) {
          var sp = pickRespawn(st, t);
          t.x = sp.x; t.y = sp.y; t.a = sp.a; t.bodyA = sp.a;
          t.alive = true; t.deadT = 0; t.hp = t.maxHp; t.invuln = 1.4; t.cool = 0.25;
          st.events.push({ type: 'respawn', slot: t.slot, x: t.x, y: t.y });
        }
        continue;
      }

      var spd = TANK_SPEED * (t.speedT > 0 ? 1.45 : 1.0);
      var ox = t.x, oy = t.y;
      var fireNow = false;

      if (t.human) {
        var inp = t.ctrl === 0 ? (inputs.p1 || {}) : (inputs.p2 || {});
        if (inp.mode === 'mouse' && !st.duo && inp.tx != null && inp.ty != null) {
          // 1-HAND MOUSE-STEER: drive smoothly toward cursor & auto-aim turret at cursor!
          var mdx = inp.tx - t.x, mdy = inp.ty - t.y;
          var md = Math.hypot(mdx, mdy);
          if (md > 4) {
            var targetA = Math.atan2(mdy, mdx);
            t.a += angDiff(t.a, targetA) * Math.min(1, dt * 18);
          }
          if (md > 26) {
            var throttle = clamp((md - 24) / 72, 0.28, 1.0);
            t.x += (mdx / md) * spd * throttle * dt;
            t.y += (mdy / md) * spd * throttle * dt;
            t.bodyA += angDiff(t.bodyA, Math.atan2(mdy, mdx)) * Math.min(1, dt * 14);
          }
        } else {
          // Direct 8-way keyboard driving (1P fallback OR 2P P1/P2)
          var kx = inp.mx || 0, ky = inp.my || 0;
          var kLen = Math.hypot(kx, ky);
          if (kLen > 0) {
            var ux = kx / kLen, uy = ky / kLen;
            t.x += ux * spd * dt;
            t.y += uy * spd * dt;
            var moveA = Math.atan2(uy, ux);
            t.bodyA += angDiff(t.bodyA, moveA) * Math.min(1, dt * 16);
            t.a += angDiff(t.a, moveA) * Math.min(1, dt * 18);
          }
        }
        fireNow = !!inp.fire;
      } else {
        var biInp = thinkBot(st, t, dt);
        var bLen = Math.hypot(biInp.mx, biInp.my);
        if (bLen > 0.01) {
          var bSp = Math.min(1, bLen) * spd;
          t.x += (biInp.mx / bLen) * bSp * dt;
          t.y += (biInp.my / bLen) * bSp * dt;
          t.bodyA += angDiff(t.bodyA, Math.atan2(biInp.my, biInp.mx)) * Math.min(1, dt * 10);
        }
        t.a += angDiff(t.a, biInp.aimA) * Math.min(1, dt * 10);
        fireNow = biInp.fire;
      }

      resolveTank(st, t);
      t.tread += Math.hypot(t.x - ox, t.y - oy);

      if (fireNow) fireTank(st, t);

      // Boost pads
      for (var p2 = 0; p2 < st.pads.length; p2++) {
        var pad = st.pads[p2];
        if (pad.cd <= 0 && Math.hypot(t.x - pad.x, t.y - pad.y) < TANK_R + pad.r * 0.8) {
          pad.cd = 4.0;
          t.speedT = Math.max(t.speedT, 3.6);
          st.events.push({ type: 'boost', slot: t.slot, x: pad.x, y: pad.y });
        }
      }

      // Collect power-ups
      for (var pk = st.pickups.length - 1; pk >= 0; pk--) {
        var pu = st.pickups[pk];
        if (pu.dead) continue;
        if (Math.hypot(t.x - pu.x, t.y - pu.y) < TANK_R + 22) {
          pu.dead = true;
          if (pu.power === 'triple') { t.weapon = 'triple'; t.ammo = 4; }
          else if (pu.power === 'giant') { t.weapon = 'giant'; t.ammo = 3; }
          else if (pu.power === 'speed') { t.speedT = 5.0; }
          else if (pu.power === 'shield') { t.shieldT = 8.0; }
          st.events.push({ type: 'pickup', slot: t.slot, human: t.human, power: pu.power, x: pu.x, y: pu.y });
        }
      }
    }

    // Tank vs tank friendly bumper separation
    for (var ta = 0; ta < st.tanks.length; ta++) {
      var a1 = st.tanks[ta]; if (!a1.alive) continue;
      for (var tb = ta + 1; tb < st.tanks.length; tb++) {
        var b1 = st.tanks[tb]; if (!b1.alive) continue;
        var tdx = b1.x - a1.x, tdy = b1.y - a1.y, td = Math.hypot(tdx, tdy);
        var minTD = TANK_R * 2.1;
        if (td < minTD && td > 0.01) {
          var push = (minTD - td) * 0.5;
          a1.x -= (tdx / td) * push; a1.y -= (tdy / td) * push;
          b1.x += (tdx / td) * push; b1.y += (tdy / td) * push;
          resolveTank(st, a1); resolveTank(st, b1);
        }
      }
    }

    // Tick pickups
    for (var pk2 = st.pickups.length - 1; pk2 >= 0; pk2--) {
      st.pickups[pk2].life -= dt;
      if (st.pickups[pk2].dead || st.pickups[pk2].life <= 0) st.pickups.splice(pk2, 1);
    }

    // Step paintballs (with clean 1-ricochet wall bounce + safe own-ball deflection!)
    stepBalls(st, dt);

    return st.events;
  }

  function stepBalls(st, dt) {
    var a = st.arena;
    for (var i = st.balls.length - 1; i >= 0; i--) {
      var bl = st.balls[i];
      bl.age += dt;
      bl.life -= dt;
      bl.sq = Math.max(0, bl.sq - dt * 5);
      if (bl.life <= 0) { popBall(st, bl); continue; }

      var sub = 2, sdt = dt / sub;
      for (var s = 0; s < sub && !bl.dead; s++) {
        bl.x += bl.vx * sdt;
        bl.y += bl.vy * sdt;

        // 1. Arena boundary bounce
        var bounced = false;
        if (bl.x - bl.r < a.x) { bl.x = a.x + bl.r; bl.vx = Math.abs(bl.vx); bounced = true; }
        else if (bl.x + bl.r > a.x + a.w) { bl.x = a.x + a.w - bl.r; bl.vx = -Math.abs(bl.vx); bounced = true; }
        if (bl.y - bl.r < a.y) { bl.y = a.y + bl.r; bl.vy = Math.abs(bl.vy); bounced = true; }
        else if (bl.y + bl.r > a.y + a.h) { bl.y = a.y + a.h - bl.r; bl.vy = -Math.abs(bl.vy); bounced = true; }

        // 2. Solid toy blocks bounce
        for (var bi = 0; bi < st.blocks.length && !bl.dead; bi++) {
          var blk = st.blocks[bi];
          var hb = collideCircleRect(bl.x, bl.y, bl.r, blk.x, blk.y, blk.w, blk.h);
          if (hb) {
            bl.x = hb.x; bl.y = hb.y;
            var dot = bl.vx * hb.nx + bl.vy * hb.ny;
            if (dot < 0) { bl.vx -= 2 * dot * hb.nx; bl.vy -= 2 * dot * hb.ny; }
            bounced = true;
          }
        }

        if (bounced) {
          bl.bounces++;
          bl.sq = 0.65;
          if (bl.bounces > bl.maxBounces) { popBall(st, bl); break; }
          st.events.push({ type: 'bounce', slot: bl.slot, x: bl.x, y: bl.y, bounces: bl.bounces });
        }

        // 3. Destructible paint crates!
        for (var ci = 0; ci < st.crates.length && !bl.dead; ci++) {
          var cr = st.crates[ci];
          if (!cr.alive) continue;
          if (collideCircleRect(bl.x, bl.y, bl.r, cr.x - cr.half, cr.y - cr.half, cr.half * 2, cr.half * 2)) {
            destroyCrate(st, cr, bl.slot);
            if (!bl.giant) popBall(st, bl);
          }
        }
        if (bl.dead) break;

        // 4. Explosive paint barrels!
        for (var ri = 0; ri < st.barrels.length && !bl.dead; ri++) {
          var br = st.barrels[ri];
          if (!br.alive) continue;
          if (Math.hypot(bl.x - br.x, bl.y - br.y) < bl.r + br.r) {
            explodeBarrel(st, br, bl.owner);
            popBall(st, bl);
          }
        }
        if (bl.dead) break;

        // 5. Tanks!
        for (var ti = 0; ti < st.tanks.length && !bl.dead; ti++) {
          var tk = st.tanks[ti];
          if (!tk.alive) continue;
          var own = tk === bl.owner;
          if (own && bl.age < 0.25) continue;
          var dx = bl.x - tk.x, dy = bl.y - tk.y, d = Math.hypot(dx, dy);
          if (d < TANK_R + bl.r) {
            if (own && !st.selfDamage) {
              // SAFE OWN-BALL BOING! Zero self-ricochet suicide!
              var nx = d > 0.01 ? dx / d : 1, ny = d > 0.01 ? dy / d : 0;
              bl.x = tk.x + nx * (TANK_R + bl.r + 2);
              bl.y = tk.y + ny * (TANK_R + bl.r + 2);
              var dot2 = bl.vx * nx + bl.vy * ny;
              if (dot2 < 0) { bl.vx -= 2 * dot2 * nx; bl.vy -= 2 * dot2 * ny; }
              bl.sq = 0.7;
              if (tk.boingCd <= 0) {
                tk.boingCd = 0.45;
                st.events.push({ type: 'boing', slot: tk.slot, x: tk.x, y: tk.y });
              }
            } else {
              damageTank(st, tk, bl.owner, bl.x, bl.y);
              popBall(st, bl);
            }
          }
        }
      }
    }
    var n = 0;
    for (var k = 0; k < st.balls.length; k++) if (!st.balls[k].dead) st.balls[n++] = st.balls[k];
    st.balls.length = n;
  }

  function popBall(st, bl) {
    if (bl.dead) return;
    bl.dead = true;
    if (bl.owner && bl.owner.activeBalls > 0) bl.owner.activeBalls--;
    st.events.push({ type: 'ballPop', slot: bl.slot, x: bl.x, y: bl.y, giant: bl.giant });
  }

  window.TS_ENGINE = {
    W: W, H: H, AX: AX, AY: AY, AW: AW, AH: AH,
    TANK_R: TANK_R, BALL_R: BALL_R, TARGET_SPLATS: TARGET_SPLATS,
    STAGES: STAGES, DUO_ARENA: DUO_ARENA, BOT_NAMES: BOT_NAMES,
    create: create,
    step: step,
    fireTank: fireTank,
    traceAim: traceAim,
    raycast: raycast,
    damageTank: damageTank
  };
})();

/* Cannon Buckets (مدفع الكرات) — Rapid-Fire Multi-Ball Peg Party Engine.
 * Pure deterministic JS state machine: zero DOM, zero Kit, zero randomness, zero storage. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CB = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var WALL_L = 44, WALL_R = 1236, CEIL_Y = 44, FLOOR_Y = 744;
  var CANNON_X = 640, CANNON_Y = 92;
  var MIN_ANGLE = -1.22, MAX_ANGLE = 1.22;
  var AIM_SPEED = 2.05;
  var LAUNCH_SPEED = 795;
  var GRAVITY = 710;
  var BALL_R = 13;
  var MAX_BALLS = 36;
  var STAGE_DURATION = 30;
  var FIRE_INTERVAL = 0.45;
  var FEVER_FIRE_INTERVAL = 0.28;
  var FEVER_HITS = 10;
  var FEVER_DURATION = 6.0;
  var SAVE_VERSION = 2;

  var RAINBOW = ['#ff5c7a', '#ff9f1c', '#ffd23f', '#3ddc84', '#33b5ff', '#b388ff'];

  var BALL_STYLES = [
    { id: 'berry', name: 'كرة التوت', icon: '🫐', cost: 0, fill: '#4d7cff', light: '#99baff', dark: '#2344b5', trail: '#7aa6ff' },
    { id: 'strawberry', name: 'كرة الفراولة', icon: '🍓', cost: 35, fill: '#ff4d79', light: '#ff9cb5', dark: '#b81f47', trail: '#ff80a1' },
    { id: 'star', name: 'كرة النجوم', icon: '⭐', cost: 75, fill: '#ffd23f', light: '#fff2a6', dark: '#c98a00', trail: '#ffe270' },
    { id: 'frog', name: 'كرة الضفدع', icon: '🐸', cost: 125, fill: '#4cd964', light: '#a2f2b0', dark: '#1e8c35', trail: '#7de890' },
    { id: 'galaxy', name: 'كرة المجرة', icon: '🌌', cost: 190, fill: '#8a52ff', light: '#d0b3ff', dark: '#461e9e', trail: '#b58cff' },
    { id: 'gold', name: 'الكرة الذهبية', icon: '👑', cost: 275, fill: '#ffb81c', light: '#fff6b8', dark: '#b36b00', trail: '#ffdf6b' }
  ];

  var BUCKET_THEMES = [
    { color: '#33b5ff', accent: '#94dbff', dark: '#146cb3' },
    { color: '#ff5c7a', accent: '#ff9eb0', dark: '#b82545' },
    { color: '#ffb81c', accent: '#fff2a6', dark: '#b36b00' },
    { color: '#3ddc84', accent: '#9bf2c0', dark: '#19874c' }
  ];

  var PEG_COLORS = ['#ff6b9d', '#ffb830', '#3ddc84', '#4cc9f0', '#b388ff', '#ff7b54'];

  function pegArc(cx, cy, rx, ry, count, a0, a1, r) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var t = count > 1 ? i / (count - 1) : 0.5;
      var a = a0 + (a1 - a0) * t;
      out.push([Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), r || 20]);
    }
    return out;
  }

  function pegRow(x0, x1, y, count, r) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var t = count > 1 ? i / (count - 1) : 0.5;
      out.push([Math.round(x0 + (x1 - x0) * t), y, r || 20]);
    }
    return out;
  }

  // 12 snappy 30-second Rapid-Fire Peg Party stages with moving x2/x3 gates & sliding bonus buckets!
  var STAGES = [
    { // 1: Rainbow welcome party
      name: 'حفلة البداية', target: 900, dur: 30,
      buckets: [
        { x: 255, w: 152, mult: 1 },
        { x: 640, w: 146, mult: 3, moveAmp: 120, moveSpd: 1.05 },
        { x: 1025, w: 152, mult: 2 }
      ],
      pegs: pegArc(640, 325, 250, 92, 7, 0.15, Math.PI - 0.15, 20).concat(pegRow(360, 920, 470, 5, 19)),
      gates: [{ x: 640, y: 248, w: 146, mult: 2, moveAmp: 195, moveSpd: 1.25 }],
      stars: [[440, 375], [840, 375]]
    },
    { // 2: x2 & x3 Gate Cascade
      name: 'بوابات المضاعفة', target: 1150, dur: 30,
      buckets: [
        { x: 250, w: 146, mult: 2 },
        { x: 640, w: 144, mult: 3, moveAmp: 125, moveSpd: 1.2 },
        { x: 1030, w: 146, mult: 2 }
      ],
      pegs: pegRow(340, 940, 310, 6, 19).concat(pegRow(420, 860, 440, 5, 19)),
      gates: [
        { x: 460, y: 235, w: 130, mult: 2, moveAmp: 130, moveSpd: 1.35 },
        { x: 820, y: 375, w: 126, mult: 3, moveAmp: 150, moveSpd: -1.4 }
      ],
      stars: [[640, 270], [350, 480], [930, 480]]
    },
    { // 3: Candy Windmill Party
      name: 'طاحونة الحلوى', target: 1300, dur: 30,
      buckets: [
        { x: 270, w: 144, mult: 2, moveAmp: 55, moveSpd: 1.1 },
        { x: 640, w: 146, mult: 3 },
        { x: 1010, w: 144, mult: 2, moveAmp: 55, moveSpd: -1.1 }
      ],
      pegs: [[280, 285, 21], [1000, 285, 21], [370, 425, 20], [910, 425, 20], [230, 470, 20], [1050, 470, 20], [510, 495, 19], [770, 495, 19]],
      mills: [{ x: 640, y: 345, len: 106, blades: 4, speed: 1.6 }],
      gates: [{ x: 640, y: 225, w: 140, mult: 2, moveAmp: 210, moveSpd: 1.3 }],
      stars: [[450, 290], [830, 290], [640, 505]]
    },
    { // 4: Spring Trampoline Party
      name: 'قفزة النوابض', target: 1400, dur: 30,
      buckets: [
        { x: 255, w: 144, mult: 2 },
        { x: 640, w: 144, mult: 3, moveAmp: 120, moveSpd: 1.25 },
        { x: 1025, w: 144, mult: 2 }
      ],
      pegs: pegRow(390, 890, 280, 5, 19).concat([[510, 395, 20], [770, 395, 20], [640, 440, 21]]),
      gates: [{ x: 640, y: 225, w: 134, mult: 3, moveAmp: 220, moveSpd: 1.45 }],
      springs: [
        { x: 430, y: 500, w: 112, angle: -0.32, power: 710 },
        { x: 850, y: 500, w: 112, angle: 0.32, power: 710 }
      ],
      stars: [[310, 375], [970, 375], [640, 355]]
    },
    { // 5: Magic Portal Hoops
      name: 'بوابات النقل السحري', target: 1500, dur: 30,
      buckets: [
        { x: 340, w: 146, mult: 2, moveAmp: 85, moveSpd: 1.15 },
        { x: 940, w: 152, mult: 3, moveAmp: 85, moveSpd: -1.15 }
      ],
      pegs: pegRow(350, 930, 345, 6, 19).concat([[500, 465, 20], [780, 465, 20], [640, 415, 21]]),
      gates: [{ x: 640, y: 225, w: 136, mult: 2, moveAmp: 200, moveSpd: 1.35 }],
      portals: [{ ax: 270, ay: 325, bx: 940, by: 255, r: 38, color: '#9c6bff' }],
      stars: [[270, 445], [640, 495], [940, 445]]
    },
    { // 6: Rainbow Pachinko Waterfall
      name: 'شلال القوس قزح', target: 1650, dur: 30,
      buckets: [
        { x: 250, w: 142, mult: 2 },
        { x: 640, w: 144, mult: 3, moveAmp: 125, moveSpd: 1.35 },
        { x: 1030, w: 142, mult: 2 }
      ],
      pegs: pegRow(290, 990, 295, 7, 18).concat(pegRow(355, 925, 395, 6, 18)).concat(pegRow(420, 860, 485, 5, 18)),
      gates: [
        { x: 640, y: 220, w: 132, mult: 2, moveAmp: 210, moveSpd: 1.5 },
        { x: 640, y: 345, w: 124, mult: 3, moveAmp: 230, moveSpd: -1.35 }
      ],
      stars: [[320, 465], [640, 440], [960, 465]]
    },
    { // 7: Twin Candy Windmills
      name: 'طاحونتان مرحتان', target: 1750, dur: 30,
      buckets: [
        { x: 280, w: 142, mult: 2, moveAmp: 55, moveSpd: 1.2 },
        { x: 640, w: 144, mult: 3 },
        { x: 1000, w: 142, mult: 2, moveAmp: 55, moveSpd: -1.2 }
      ],
      pegs: [[640, 260, 21], [640, 415, 21], [230, 415, 21], [1050, 415, 21], [460, 480, 19], [820, 480, 19]],
      mills: [
        { x: 430, y: 345, len: 92, blades: 4, speed: 1.75 },
        { x: 850, y: 345, len: 92, blades: 4, speed: -1.75 }
      ],
      gates: [{ x: 640, y: 215, w: 136, mult: 2, moveAmp: 220, moveSpd: 1.45 }],
      springs: [{ x: 640, y: 520, w: 118, angle: 0, power: 700 }],
      stars: [[430, 485], [850, 485], [640, 335]]
    },
    { // 8: Sliding Monster Trio
      name: 'ثلاثي الدلاء المتحركة', target: 1850, dur: 30,
      buckets: [
        { x: 255, w: 138, mult: 2, moveAmp: 45, moveSpd: 1.3 },
        { x: 640, w: 142, mult: 3, moveAmp: 85, moveSpd: -1.45 },
        { x: 1025, w: 138, mult: 2, moveAmp: 45, moveSpd: 1.3 }
      ],
      pegs: pegArc(640, 345, 270, 105, 8, 0.12, Math.PI - 0.12, 19).concat([[500, 300, 19], [780, 300, 19]]),
      gates: [
        { x: 480, y: 225, w: 126, mult: 2, moveAmp: 140, moveSpd: 1.5 },
        { x: 800, y: 375, w: 124, mult: 3, moveAmp: 170, moveSpd: -1.4 }
      ],
      stars: [[310, 310], [640, 475], [970, 310]]
    },
    { // 9: Star Portal Vortex
      name: 'دوامة النقل السحري', target: 1950, dur: 30,
      buckets: [
        { x: 320, w: 146, mult: 3, moveAmp: 95, moveSpd: 1.3 },
        { x: 960, w: 146, mult: 3, moveAmp: 95, moveSpd: -1.3 }
      ],
      pegs: [[640, 465, 22], [230, 430, 20], [1050, 430, 20], [475, 425, 20], [805, 425, 20], [640, 235, 19]],
      mills: [{ x: 640, y: 325, len: 98, blades: 4, speed: -1.9 }],
      gates: [{ x: 640, y: 215, w: 132, mult: 2, moveAmp: 210, moveSpd: 1.5 }],
      portals: [
        { ax: 335, ay: 280, bx: 945, by: 365, r: 36, color: '#a86bff' },
        { ax: 945, ay: 280, bx: 335, by: 365, r: 36, color: '#26d9b8' }
      ],
      stars: [[640, 520], [335, 475], [945, 475]]
    },
    { // 10: Turbo Spring Circus
      name: 'سيرك النوابض السريع', target: 2050, dur: 30,
      buckets: [
        { x: 255, w: 140, mult: 2 },
        { x: 640, w: 142, mult: 3, moveAmp: 120, moveSpd: 1.4 },
        { x: 1025, w: 140, mult: 2 }
      ],
      pegs: pegRow(340, 940, 275, 6, 19).concat([[480, 375, 20], [800, 375, 20], [640, 355, 21]]),
      gates: [
        { x: 640, y: 215, w: 128, mult: 2, moveAmp: 225, moveSpd: 1.6 },
        { x: 640, y: 425, w: 120, mult: 3, moveAmp: 185, moveSpd: -1.5 }
      ],
      springs: [
        { x: 350, y: 485, w: 106, angle: 0.28, power: 720 },
        { x: 640, y: 515, w: 110, angle: 0, power: 700 },
        { x: 930, y: 485, w: 106, angle: -0.28, power: 720 }
      ],
      stars: [[480, 310], [800, 310], [640, 265]]
    },
    { // 11: Musical Drum Maze
      name: 'متاهة الطبول الذهبية', target: 2150, dur: 30,
      buckets: [
        { x: 255, w: 138, mult: 2, moveAmp: 45, moveSpd: 1.35 },
        { x: 640, w: 140, mult: 3, moveAmp: 90, moveSpd: -1.45 },
        { x: 1025, w: 138, mult: 2, moveAmp: 45, moveSpd: 1.35 }
      ],
      pegs: pegRow(275, 1005, 255, 7, 18).concat(pegRow(340, 940, 355, 6, 18)).concat(pegRow(275, 1005, 455, 7, 18)),
      gates: [
        { x: 450, y: 305, w: 118, mult: 2, moveAmp: 145, moveSpd: 1.55 },
        { x: 830, y: 405, w: 118, mult: 3, moveAmp: 155, moveSpd: -1.55 }
      ],
      stars: [[640, 305], [410, 405], [870, 405]]
    },
    { // 12: Grand Rapid-Fire Peg Party Finale!
      name: 'الحفلة الكبرى', target: 2300, dur: 30,
      buckets: [
        { x: 255, w: 138, mult: 2, moveAmp: 45, moveSpd: 1.4 },
        { x: 640, w: 142, mult: 3, moveAmp: 95, moveSpd: -1.55 },
        { x: 1025, w: 138, mult: 2, moveAmp: 45, moveSpd: 1.4 }
      ],
      pegs: [[450, 380, 20], [830, 380, 20], [210, 455, 20], [1070, 455, 20], [640, 470, 20], [340, 265, 19], [940, 265, 19]],
      mills: [{ x: 640, y: 335, len: 94, blades: 4, speed: 1.95 }],
      gates: [
        { x: 450, y: 220, w: 124, mult: 2, moveAmp: 165, moveSpd: 1.6 },
        { x: 830, y: 220, w: 124, mult: 3, moveAmp: 165, moveSpd: -1.6 }
      ],
      portals: [{ ax: 245, ay: 325, bx: 1035, by: 325, r: 35, color: '#a86bff' }],
      springs: [
        { x: 455, y: 505, w: 98, angle: 0.24, power: 690 },
        { x: 825, y: 505, w: 98, angle: -0.24, power: 690 }
      ],
      stars: [[640, 205], [440, 445], [840, 445]]
    }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function nextRng(w) {
    w.rng = (w.rng + 0x6D2B79F5) >>> 0;
    var t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function makeEndlessLayout(w, wave) {
    var tpl = STAGES[(wave - 1 + Math.floor(nextRng(w) * 3)) % STAGES.length];
    return {
      name: 'الموجة ' + wave,
      target: Math.round((850 + (wave - 1) * 320) / 50) * 50,
      dur: wave === 1 ? 30 : 25,
      buckets: tpl.buckets.map(function (b) { return Object.assign({}, b); }),
      pegs: tpl.pegs ? tpl.pegs.slice() : [],
      mills: tpl.mills ? tpl.mills.slice() : [],
      gates: tpl.gates ? tpl.gates.map(function (g) { return Object.assign({}, g); }) : [],
      portals: tpl.portals ? tpl.portals.slice() : [],
      springs: tpl.springs ? tpl.springs.slice() : [],
      stars: tpl.stars ? tpl.stars.slice() : []
    };
  }

  function loadLayout(w, def, keepProgress) {
    var dda = w.dda;
    var mouthMul = lerp(1.22, 0.94, dda);
    var targetMul = lerp(0.82, 1.12, dda);
    var spdMul = lerp(0.78, 1.14, dda);

    w.stageName = def.name;
    w.stageDur = def.dur || STAGE_DURATION;
    w.targetScore = Math.max(400, Math.round((def.target * targetMul) / 50) * 50);
    if (keepProgress) {
      w.waveGoal = w.score + w.targetScore;
      w.timeLeft = Math.min(45, w.timeLeft + 24);
    } else {
      w.waveGoal = w.targetScore;
      w.timeLeft = w.stageDur;
      w.score = 0;
      w.balls = [];
      w.pegCombo = 0;
      w.bestCombo = 0;
      w.feverCharge = 0;
      w.feverT = 0;
      w.feverCount = 0;
      w.starsGot = 0;
      w.starTier = 0;
      w.ballsCaught = 0;
      w.ballsMissed = 0;
    }

    w.buckets = def.buckets.map(function (b, i) {
      var mult = b.mult || 1;
      var theme = mult >= 3 ? BUCKET_THEMES[2] : (mult === 2 ? BUCKET_THEMES[1] : BUCKET_THEMES[i % 2 === 0 ? 0 : 3]);
      var bw = Math.round(clamp((b.w || 144) * mouthMul, 114, 186));
      return {
        id: i,
        baseX: b.x,
        x: b.x,
        y: 636,
        w: bw,
        h: 90,
        mult: mult,
        count: 0,
        color: theme.color,
        accent: theme.accent,
        dark: theme.dark,
        moveAmp: b.moveAmp || 0,
        moveSpd: (b.moveSpd || 0) * spdMul,
        phase: i * 1.9,
        chomp: 0,
        flash: 0
      };
    });

    w.pegs = (def.pegs || []).map(function (p, i) {
      return {
        id: i,
        x: p[0],
        y: p[1],
        r: p[2] || 20,
        color: PEG_COLORS[i % PEG_COLORS.length],
        noteIdx: i % 8,
        hitAnim: 0,
        hits: 0
      };
    });

    w.mills = (def.mills || []).map(function (m, i) {
      return {
        id: i,
        x: m.x,
        y: m.y,
        len: m.len || 98,
        blades: m.blades || 4,
        angle: m.angle || 0,
        speed: (m.speed || 1.55) * spdMul,
        thick: 11
      };
    });

    w.gates = (def.gates || []).map(function (g, i) {
      return {
        id: i + 1,
        baseX: g.x,
        x: g.x,
        y: g.y,
        w: g.w || 132,
        h: 26,
        mult: g.mult === 3 ? 3 : 2,
        moveAmp: g.moveAmp || 0,
        moveSpd: (g.moveSpd || 0) * spdMul,
        phase: i * 2.1,
        flash: 0
      };
    });

    w.portals = (def.portals || []).map(function (p, i) {
      return {
        id: i,
        ax: p.ax, ay: p.ay, bx: p.bx, by: p.by,
        r: p.r || 36,
        color: p.color || '#a86bff',
        flashA: 0, flashB: 0
      };
    });

    w.springs = (def.springs || []).map(function (s, i) {
      return {
        id: i,
        x: s.x, y: s.y, w: s.w || 106,
        angle: s.angle || 0,
        power: s.power || 700,
        recoil: 0
      };
    });

    w.stars = (def.stars || []).map(function (st, i) {
      return {
        id: i,
        x: st[0], y: st[1], r: 22,
        got: false,
        respawnT: 0,
        popAnim: 0,
        phase: i * 1.1
      };
    });
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 2026) >>> 0;
    var dda = clamp(opts.dda != null ? opts.dda : 0.25, 0, 1);
    var mode = opts.mode === 'endless' ? 'endless' : 'stage';
    var stage = clamp((opts.stage | 0) || 1, 1, STAGES.length);
    var style = clamp(opts.style | 0, 0, BALL_STYLES.length - 1);
    var waitStart = opts.waitStart !== false;

    var w = {
      seed: seed,
      rng: seed || 1,
      mode: mode,
      stage: stage,
      wave: 1,
      stageName: '',
      stageDur: STAGE_DURATION,
      targetScore: 900,
      waveGoal: 900,
      dda: dda,
      style: style,
      phase: waitStart ? 'ready' : 'play', // 'ready' | 'play' | 'over'
      waiting: waitStart,
      time: 0,
      timeLeft: STAGE_DURATION,
      animTime: 0,
      score: 0,
      actions: 0,
      shotsFired: 0,
      fireCd: 0,
      angle: 0,
      recoil: 0,
      pegCombo: 0,
      bestCombo: 0,
      feverCharge: 0,
      feverT: 0,
      feverCount: 0,
      starsGot: 0,
      starTier: 0,
      ballsCaught: 0,
      ballsMissed: 0,
      nextBallId: 0,
      over: false,
      won: false,
      result: null,
      buckets: [],
      pegs: [],
      mills: [],
      gates: [],
      portals: [],
      springs: [],
      stars: [],
      balls: []
    };

    var layout = mode === 'endless' ? makeEndlessLayout(w, 1) : STAGES[stage - 1];
    loadLayout(w, layout, false);
    return w;
  }

  function muzzlePos(angle) {
    var len = 62;
    return {
      x: CANNON_X + Math.sin(angle) * len,
      y: CANNON_Y + Math.cos(angle) * len
    };
  }

  function spawnBall(w, angle, spread, opts) {
    if (w.balls.length >= MAX_BALLS) return null;
    opts = opts || {};
    var a = clamp(angle + (spread || 0), MIN_ANGLE - 0.1, MAX_ANGLE + 0.1);
    var m = opts.x != null ? { x: opts.x, y: opts.y } : muzzlePos(a);
    var id = ++w.nextBallId;
    var hueColor = opts.color || RAINBOW[id % RAINBOW.length];
    var b = {
      id: id,
      x: m.x,
      y: m.y,
      vx: opts.vx != null ? opts.vx : Math.sin(a) * LAUNCH_SPEED,
      vy: opts.vy != null ? opts.vy : Math.cos(a) * LAUNCH_SPEED,
      r: BALL_R,
      rot: 0,
      vrot: (spread * 16) || (id % 2 === 0 ? 4 : -4),
      squashX: 1.24,
      squashY: 0.78,
      age: 0,
      stallT: 0,
      portalCd: opts.portalCd || 0,
      usedGates: opts.usedGates || {},
      color: hueColor,
      val: opts.val || 1,
      fever: w.feverT > 0,
      trail: []
    };
    w.balls.push(b);
    return b;
  }

  function fireCannon(w, evs) {
    if (w.over || w.fireCd > 0) return false;
    if (w.phase === 'ready') {
      w.phase = 'play';
      w.waiting = false;
      evs.push({ type: 'roundStart', stage: w.stage, mode: w.mode });
    }
    if (w.phase !== 'play') return false;

    w.shotsFired++;
    w.actions++;
    w.recoil = 1.0;
    var fever = w.feverT > 0;
    w.fireCd = fever ? FEVER_FIRE_INTERVAL : FIRE_INTERVAL;

    if (fever) {
      spawnBall(w, w.angle, -0.055);
      spawnBall(w, w.angle, 0.055);
    } else {
      var jitter = ((w.shotsFired % 3) - 1) * 0.014;
      spawnBall(w, w.angle, jitter);
    }
    evs.push({ type: 'fire', x: CANNON_X, y: CANNON_Y, angle: w.angle, fever: fever, shotsFired: w.shotsFired });
    return true;
  }

  function collideSegment(ball, x1, y1, x2, y2, halfThick, restitution, minOut, addVx, addVy) {
    var dx = x2 - x1, dy = y2 - y1;
    var lenSq = dx * dx + dy * dy || 1;
    var t = clamp(((ball.x - x1) * dx + (ball.y - y1) * dy) / lenSq, 0, 1);
    var cx = x1 + dx * t, cy = y1 + dy * t;
    var nx = ball.x - cx, ny = ball.y - cy;
    var d = Math.sqrt(nx * nx + ny * ny) || 0.001;
    var minD = ball.r + halfThick;
    if (d >= minD) return null;
    nx /= d; ny /= d;
    ball.x = cx + nx * (minD + 0.5);
    ball.y = cy + ny * (minD + 0.5);
    var rvx = ball.vx - (addVx || 0);
    var rvy = ball.vy - (addVy || 0);
    var vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      var bounce = Math.max(minOut || 0, -vn * restitution);
      ball.vx = rvx + nx * (bounce - vn) + (addVx || 0);
      ball.vy = rvy + ny * (bounce - vn) + (addVy || 0);
      ball.vrot = clamp(ball.vx * 0.025, -14, 14);
      ball.squashX = 1.24;
      ball.squashY = 0.78;
    }
    return { x: cx, y: cy, t: t, nx: nx, ny: ny };
  }

  function calcStars(w) {
    if (w.score < w.targetScore) return 0;
    if (w.score >= Math.round(w.targetScore * 1.9)) return 3;
    if (w.score >= Math.round(w.targetScore * 1.4)) return 2;
    return 1;
  }

  function checkStarMilestone(w, evs) {
    if (w.mode !== 'stage') return;
    var nextTier = calcStars(w);
    if (nextTier > w.starTier) {
      w.starTier = nextTier;
      evs.push({ type: 'starTier', stars: nextTier, x: W * 0.5, y: 170 });
    }
  }

  function finishRound(w, evs) {
    if (w.over) return;
    w.phase = 'over';
    w.over = true;
    var won = w.mode === 'endless' ? (w.wave > 1 || w.score >= w.targetScore) : (w.score >= w.targetScore);
    w.won = won;
    var stars = w.mode === 'stage' ? calcStars(w) : Math.min(3, w.wave);
    var coins;
    if (w.mode === 'endless') {
      coins = 10 + Math.min(90, Math.floor(w.score / 70)) + (w.wave - 1) * 10;
    } else if (won) {
      coins = 16 + stars * 12 + w.feverCount * 4;
    } else {
      coins = 8 + Math.min(20, Math.floor(w.score / 80));
    }
    w.result = {
      won: won,
      mode: w.mode,
      stage: w.stage,
      wave: w.wave,
      stars: stars,
      starsGot: w.starsGot,
      score: w.score,
      targetScore: w.targetScore,
      coins: coins,
      shotsFired: w.shotsFired,
      bestCombo: w.bestCombo,
      feverCount: w.feverCount,
      ballsCaught: w.ballsCaught,
      ballsMissed: w.ballsMissed
    };
    evs.push({ type: 'roundEnd', result: w.result });
  }

  function triggerFeverBlast(w, originPeg, evs) {
    w.feverCharge = 0;
    w.feverT = FEVER_DURATION;
    w.feverCount++;
    var popped = 0;
    for (var i = 0; i < w.pegs.length; i++) {
      var pg = w.pegs[i];
      if (Math.hypot(pg.x - originPeg.x, pg.y - originPeg.y) <= 270) {
        pg.hitAnim = 1.0;
        popped++;
      }
    }
    var bonus = 100 + popped * 20;
    w.score += bonus;
    checkStarMilestone(w, evs);
    evs.push({ type: 'feverBlast', x: originPeg.x, y: originPeg.y, bonus: bonus, popped: popped });
  }

  function stepBalls(w, dt, evs) {
    var magnetStr = lerp(360, 80, w.dda);
    var feverMul = w.feverT > 0 ? 2 : 1;

    for (var i = w.balls.length - 1; i >= 0; i--) {
      var b = w.balls[i];
      b.age += dt;
      b.portalCd = Math.max(0, b.portalCd - dt);
      b.squashX = lerp(b.squashX, 1, Math.min(1, dt * 11));
      b.squashY = lerp(b.squashY, 1, Math.min(1, dt * 11));

      b.vy += GRAVITY * dt;
      b.vx *= Math.pow(0.9985, dt * 60);

      // Friendly mouth magnet pulling falling balls into nearby buckets
      if (b.vy > 0 && b.y > 510 && b.y < 632) {
        var bestBk = null, bestDx = 1e9;
        for (var bi = 0; bi < w.buckets.length; bi++) {
          var bk = w.buckets[bi];
          var mdx = bk.x - b.x;
          if (Math.abs(mdx) < bk.w * 0.78 && Math.abs(mdx) < Math.abs(bestDx)) {
            bestDx = mdx;
            bestBk = bk;
          }
        }
        if (bestBk) {
          b.vx += clamp(bestDx * 2.4, -magnetStr, magnetStr) * dt;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vrot * dt;

      if (b.age > 0.02) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 6) b.trail.shift();
      }

      // Arena walls & ceiling
      if (b.x - b.r < WALL_L) {
        b.x = WALL_L + b.r;
        b.vx = Math.abs(b.vx) * 0.85;
        b.squashX = 0.8; b.squashY = 1.22;
        evs.push({ type: 'wall', x: WALL_L, y: b.y });
      } else if (b.x + b.r > WALL_R) {
        b.x = WALL_R - b.r;
        b.vx = -Math.abs(b.vx) * 0.85;
        b.squashX = 0.8; b.squashY = 1.22;
        evs.push({ type: 'wall', x: WALL_R, y: b.y });
      }
      if (b.y - b.r < CEIL_Y) {
        b.y = CEIL_Y + b.r;
        b.vy = Math.abs(b.vy) * 0.78;
      }

      // Sparkling Musical Drum Pegs
      for (var pi = 0; pi < w.pegs.length; pi++) {
        var peg = w.pegs[pi];
        var pdx = b.x - peg.x, pdy = b.y - peg.y;
        var pd = Math.sqrt(pdx * pdx + pdy * pdy) || 0.001;
        var pMin = b.r + peg.r;
        if (pd < pMin) {
          var pnx = pdx / pd, pny = pdy / pd;
          b.x = peg.x + pnx * (pMin + 0.5);
          b.y = peg.y + pny * (pMin + 0.5);
          var pvn = b.vx * pnx + b.vy * pny;
          if (pvn < 0) {
            var imp = Math.max(255, -pvn * 0.87);
            b.vx += pnx * (imp - pvn);
            b.vy += pny * (imp - pvn);
            if (Math.abs(pnx) < 0.08 && pny < -0.9) {
              b.vx += (b.id % 2 === 0 ? 1 : -1) * 78;
            }
            b.vrot = clamp(b.vx * 0.025, -14, 14);
            b.squashX = 1.26; b.squashY = 0.76;
            peg.hitAnim = 1.0;
            peg.hits++;
            w.pegCombo++;
            if (w.pegCombo > w.bestCombo) w.bestCombo = w.pegCombo;
            var pegPts = (12 + Math.min(5, w.pegCombo) * 3) * feverMul;
            w.score += pegPts;
            checkStarMilestone(w, evs);
            evs.push({ type: 'peg', x: peg.x, y: peg.y, combo: w.pegCombo, noteIdx: peg.noteIdx, color: peg.color, pts: pegPts });

            if (w.feverT <= 0) {
              w.feverCharge++;
              if (w.feverCharge >= FEVER_HITS) {
                triggerFeverBlast(w, peg, evs);
              }
            }
          }
        }
      }

      // Spinning Candy Windmills
      for (var mi = 0; mi < w.mills.length; mi++) {
        var mill = w.mills[mi];
        var hdx = b.x - mill.x, hdy = b.y - mill.y;
        var hd = Math.sqrt(hdx * hdx + hdy * hdy) || 0.001;
        if (hd < b.r + 16) {
          var hnx = hdx / hd, hny = hdy / hd;
          b.x = mill.x + hnx * (b.r + 16.5);
          b.y = mill.y + hny * (b.r + 16.5);
          var hvn = b.vx * hnx + b.vy * hny;
          if (hvn < 0) {
            b.vx -= 1.8 * hvn * hnx;
            b.vy -= 1.8 * hvn * hny;
          }
        }
        var stepA = (Math.PI * 2) / mill.blades;
        for (var k = 0; k < mill.blades; k++) {
          var ba = mill.angle + k * stepA;
          var ex = mill.x + Math.cos(ba) * mill.len;
          var ey = mill.y + Math.sin(ba) * mill.len;
          var tang = mill.speed * mill.len * 0.65;
          var tvx = -Math.sin(ba) * tang;
          var tvy = Math.cos(ba) * tang;
          var hit = collideSegment(b, mill.x, mill.y, ex, ey, mill.thick, 0.88, 280, tvx * 0.55, tvy * 0.55);
          if (hit) {
            evs.push({ type: 'mill', x: hit.x, y: hit.y });
            break;
          }
        }
      }

      // Spring Paddles
      for (var si = 0; si < w.springs.length; si++) {
        var sp = w.springs[si];
        var cs = Math.cos(sp.angle), sn = Math.sin(sp.angle);
        var hw = sp.w * 0.5;
        var hitSp = collideSegment(b, sp.x - cs * hw, sp.y - sn * hw, sp.x + cs * hw, sp.y + sn * hw, 12, 1.02, sp.power, 0, 0);
        if (hitSp) {
          sp.recoil = 1.0;
          w.score += 20 * feverMul;
          checkStarMilestone(w, evs);
          evs.push({ type: 'spring', x: hitSp.x, y: hitSp.y });
        }
      }

      // Moving x2 / x3 Multiplier Gates!
      for (var gi = 0; gi < w.gates.length; gi++) {
        var gate = w.gates[gi];
        if (!b.usedGates[gate.id] && Math.abs(b.x - gate.x) < gate.w * 0.5 + b.r * 0.4 && Math.abs(b.y - gate.y) < gate.h * 0.5 + b.r * 0.4) {
          b.usedGates[gate.id] = true;
          gate.flash = 1.0;
          w.score += 25 * gate.mult * feverMul;
          checkStarMilestone(w, evs);
          var extras = gate.mult - 1;
          var spawnedExtras = 0;
          for (var c = 0; c < extras; c++) {
            if (w.balls.length >= MAX_BALLS) break;
            var cloneUsed = {};
            for (var key in b.usedGates) cloneUsed[key] = b.usedGates[key];
            var side = c % 2 === 0 ? 1 : -1;
            var kick = (90 + c * 28) * side;
            spawnBall(w, 0, 0, {
              x: clamp(b.x + side * 9, WALL_L + BALL_R, WALL_R - BALL_R),
              y: b.y + 4,
              vx: b.vx + kick,
              vy: Math.max(b.vy, 130),
              portalCd: b.portalCd,
              usedGates: cloneUsed,
              val: b.val
            });
            spawnedExtras++;
          }
          if (spawnedExtras < extras) {
            b.val = Math.min(6, b.val + (extras - spawnedExtras));
          }
          b.vx *= 0.85;
          evs.push({ type: 'gate', x: gate.x, y: gate.y, mult: gate.mult });
        }
      }

      // Teleport Hoops
      if (b.portalCd <= 0) {
        for (var ti = 0; ti < w.portals.length; ti++) {
          var pr = w.portals[ti];
          var dA = Math.hypot(b.x - pr.ax, b.y - pr.ay);
          var dB = Math.hypot(b.x - pr.bx, b.y - pr.by);
          if (dA < pr.r + b.r * 0.35) {
            b.x = pr.bx; b.y = pr.by;
            b.vy = Math.max(b.vy, 220);
            b.portalCd = 0.48;
            b.trail.length = 0;
            pr.flashA = 1.0; pr.flashB = 1.0;
            w.score += 25 * feverMul;
            checkStarMilestone(w, evs);
            evs.push({ type: 'portal', x: pr.bx, y: pr.by, color: pr.color });
            break;
          } else if (dB < pr.r + b.r * 0.35) {
            b.x = pr.ax; b.y = pr.ay;
            b.vy = Math.max(b.vy, 220);
            b.portalCd = 0.48;
            b.trail.length = 0;
            pr.flashA = 1.0; pr.flashB = 1.0;
            w.score += 25 * feverMul;
            checkStarMilestone(w, evs);
            evs.push({ type: 'portal', x: pr.ax, y: pr.ay, color: pr.color });
            break;
          }
        }
      }

      // Respawning Golden Bonus Stars
      for (var sti = 0; sti < w.stars.length; sti++) {
        var st = w.stars[sti];
        if (!st.got && Math.hypot(b.x - st.x, b.y - st.y) < b.r + st.r + 5) {
          st.got = true;
          st.popAnim = 1.0;
          st.respawnT = 6.5;
          w.starsGot++;
          var stPts = 140 * feverMul;
          w.score += stPts;
          checkStarMilestone(w, evs);
          evs.push({ type: 'star', x: st.x, y: st.y, idx: w.starsGot, pts: stPts });
        }
      }

      // Clamp max velocity
      var spSq = b.vx * b.vx + b.vy * b.vy;
      if (spSq > 1180 * 1180) {
        var sc = 1180 / Math.sqrt(spSq);
        b.vx *= sc; b.vy *= sc;
      }

      // Anti-stall nudge
      if (spSq < 60 * 60) {
        b.stallT += dt;
        if (b.stallT > 0.9) {
          b.stallT = 0;
          b.vy += 200;
          b.vx += (b.id % 2 === 0 ? 1 : -1) * 140;
        }
      } else {
        b.stallT = 0;
      }

      // Sliding Bonus Monster Buckets!
      var caught = false;
      for (var kb = 0; kb < w.buckets.length; kb++) {
        var bkt = w.buckets[kb];
        var halfW = bkt.w * 0.5;
        var rimY = bkt.y - bkt.h * 0.42;

        // Rounded rim bumpers
        var rims = [bkt.x - halfW, bkt.x + halfW];
        for (var ri = 0; ri < 2; ri++) {
          var rdx = b.x - rims[ri], rdy = b.y - rimY;
          var rd = Math.sqrt(rdx * rdx + rdy * rdy) || 0.001;
          var rMin = b.r + 7;
          if (rd < rMin) {
            var rnx = rdx / rd, rny = rdy / rd;
            b.x = rims[ri] + rnx * (rMin + 0.5);
            b.y = rimY + rny * (rMin + 0.5);
            var rvn = b.vx * rnx + b.vy * rny;
            if (rvn < 0) {
              b.vx -= 1.6 * rvn * rnx;
              b.vy -= 1.6 * rvn * rny;
            }
          }
        }

        // Catch inside mouth!
        if (Math.abs(b.x - bkt.x) < halfW - 2 && b.y > rimY + 1 && b.y < bkt.y + bkt.h * 0.44 && b.vy > -60) {
          caught = true;
          bkt.chomp = 1.0;
          bkt.flash = 1.0;
          bkt.count++;
          w.ballsCaught++;
          var catchPts = Math.round(60 * bkt.mult * b.val * feverMul);
          w.score += catchPts;
          checkStarMilestone(w, evs);
          evs.push({ type: 'bucket', x: bkt.x, y: rimY, bucketId: bkt.id, mult: bkt.mult, pts: catchPts, color: bkt.color });
          break;
        }
      }

      if (caught) {
        w.balls.splice(i, 1);
      } else if (b.y - b.r > FLOOR_Y || b.age > 9) {
        w.ballsMissed++;
        w.pegCombo = 0;
        w.balls.splice(i, 1);
        evs.push({ type: 'miss', x: clamp(b.x, WALL_L + 30, WALL_R - 30), y: H - 16 });
      }
    }
  }

  function previewArc(w) {
    var dots = [];
    var count = Math.round(lerp(22, 12, w.dda));
    var m = muzzlePos(w.angle);
    var x = m.x, y = m.y;
    var vx = Math.sin(w.angle) * LAUNCH_SPEED;
    var vy = Math.cos(w.angle) * LAUNCH_SPEED;
    var dt = 1 / 60;
    var bounced = false;

    for (var s = 0; s < count * 2; s++) {
      vy += GRAVITY * dt;
      vx *= 0.9985;
      x += vx * dt;
      y += vy * dt;

      if (x - BALL_R < WALL_L) { x = WALL_L + BALL_R; vx = Math.abs(vx) * 0.85; bounced = true; }
      else if (x + BALL_R > WALL_R) { x = WALL_R - BALL_R; vx = -Math.abs(vx) * 0.85; bounced = true; }

      if (!bounced) {
        for (var pi = 0; pi < w.pegs.length; pi++) {
          var peg = w.pegs[pi];
          var dx = x - peg.x, dy = y - peg.y;
          var d = Math.sqrt(dx * dx + dy * dy) || 0.001;
          var minD = BALL_R + peg.r;
          if (d < minD) {
            var nx = dx / d, ny = dy / d;
            x = peg.x + nx * minD;
            y = peg.y + ny * minD;
            var vn = vx * nx + vy * ny;
            if (vn < 0) {
              var imp = Math.max(255, -vn * 0.87);
              vx += nx * (imp - vn);
              vy += ny * (imp - vn);
              bounced = true;
            }
            break;
          }
        }
      }

      if (s % 2 === 1) dots.push({ x: x, y: y, bounced: bounced });
      if (y > 625) break;
    }
    return dots;
  }

  function step(w, dt, input) {
    dt = clamp(dt || 0, 0, 0.05);
    input = input || {};
    var evs = [];
    if (w.over) return evs;

    w.animTime += dt;
    w.recoil = Math.max(0, w.recoil - dt * 5.0);
    w.fireCd = Math.max(0, w.fireCd - dt);
    if (w.feverT > 0) w.feverT = Math.max(0, w.feverT - dt);

    // Contraption motion (stays lively on frame 1!)
    for (var mi = 0; mi < w.mills.length; mi++) {
      w.mills[mi].angle += w.mills[mi].speed * dt;
    }
    for (var gi = 0; gi < w.gates.length; gi++) {
      var gt = w.gates[gi];
      if (gt.moveAmp > 0) {
        gt.phase += gt.moveSpd * dt;
        gt.x = clamp(gt.baseX + Math.sin(gt.phase) * gt.moveAmp, WALL_L + gt.w * 0.55, WALL_R - gt.w * 0.55);
      }
      gt.flash = Math.max(0, gt.flash - dt * 3.4);
    }
    for (var bi = 0; bi < w.buckets.length; bi++) {
      var bk = w.buckets[bi];
      if (bk.moveAmp > 0) {
        bk.phase += bk.moveSpd * dt;
        bk.x = clamp(bk.baseX + Math.sin(bk.phase) * bk.moveAmp, WALL_L + bk.w * 0.55, WALL_R - bk.w * 0.55);
      }
      bk.chomp = Math.max(0, bk.chomp - dt * 3.5);
      bk.flash = Math.max(0, bk.flash - dt * 2.8);
    }
    for (var pi = 0; pi < w.pegs.length; pi++) {
      w.pegs[pi].hitAnim = Math.max(0, w.pegs[pi].hitAnim - dt * 3.8);
    }
    for (var ti = 0; ti < w.portals.length; ti++) {
      w.portals[ti].flashA = Math.max(0, w.portals[ti].flashA - dt * 3.0);
      w.portals[ti].flashB = Math.max(0, w.portals[ti].flashB - dt * 3.0);
    }
    for (var si = 0; si < w.springs.length; si++) {
      w.springs[si].recoil = Math.max(0, w.springs[si].recoil - dt * 4.5);
    }
    for (var sti = 0; sti < w.stars.length; sti++) {
      var star = w.stars[sti];
      star.popAnim = Math.max(0, star.popAnim - dt * 2.8);
      if (star.got && w.phase === 'play') {
        star.respawnT -= dt;
        if (star.respawnT <= 0) star.got = false;
      }
    }

    // Player aiming works smoothly in both 'ready' and 'play'
    var aimDir = input.aimDir | 0;
    if (aimDir !== 0) {
      w.angle = clamp(w.angle + aimDir * AIM_SPEED * dt, MIN_ANGLE, MAX_ANGLE);
      if (w.phase === 'play') w.actions++;
    } else if (input.aimX != null && input.aimY != null) {
      var targetA = clamp(Math.atan2(input.aimX - CANNON_X, Math.max(40, input.aimY - CANNON_Y)), MIN_ANGLE, MAX_ANGLE);
      if (Math.abs(targetA - w.angle) > 0.004) {
        w.angle = targetA;
        if (input.aimMoved && w.phase === 'play') w.actions++;
      }
    }

    // Tap or hold Left-Click / Space -> Rapid-Fire stream every 0.45s (0.28s in Fever!)
    if (input.fire || input.firing) {
      fireCannon(w, evs);
    }

    // Do not advance round timer until first shot is fired!
    if (w.phase === 'ready') return evs;

    w.time += dt;
    w.timeLeft = Math.max(0, w.timeLeft - dt);

    stepBalls(w, dt, evs);

    // Check 30s buzzer or Endless wave clear
    if (w.mode === 'endless' && w.score >= w.waveGoal) {
      w.wave++;
      loadLayout(w, makeEndlessLayout(w, w.wave), true);
      evs.push({ type: 'nextWave', wave: w.wave, targetScore: w.waveGoal });
    } else if (w.timeLeft <= 0) {
      finishRound(w, evs);
    }

    return evs;
  }

  function defaultSave() {
    var stars = [];
    for (var i = 0; i < STAGES.length; i++) stars.push(0);
    return {
      v: SAVE_VERSION,
      coins: 0,
      unlocked: 1,
      stars: stars,
      styles: [0],
      style: 0,
      bestScore: 0,
      bestEndless: 0,
      bestWave: 0,
      clears: 0,
      periodTs: 0
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || (raw.v !== SAVE_VERSION && raw.v !== 1)) return d;
    d.coins = Math.max(0, raw.coins | 0);
    d.unlocked = clamp((raw.unlocked | 0) || 1, 1, STAGES.length);
    d.bestScore = Math.max(0, raw.bestScore | 0);
    d.bestEndless = Math.max(0, raw.bestEndless | 0);
    d.bestWave = Math.max(0, raw.bestWave | 0);
    d.clears = Math.max(0, raw.clears | 0);
    d.periodTs = typeof raw.periodTs === 'number' && isFinite(raw.periodTs) ? raw.periodTs : 0;
    if (Array.isArray(raw.stars)) {
      for (var i = 0; i < STAGES.length; i++) {
        d.stars[i] = clamp(raw.stars[i] | 0, 0, 3);
      }
    }
    if (Array.isArray(raw.styles)) {
      var seen = { 0: true };
      var out = [0];
      for (var j = 0; j < raw.styles.length; j++) {
        var id = raw.styles[j] | 0;
        if (id >= 0 && id < BALL_STYLES.length && !seen[id]) { seen[id] = true; out.push(id); }
      }
      d.styles = out;
    }
    var st = raw.style | 0;
    d.style = d.styles.indexOf(st) !== -1 ? st : 0;
    return d;
  }

  function buyItem(save, idx) {
    if (idx < 0 || idx >= BALL_STYLES.length) return 'invalid';
    if (save.styles.indexOf(idx) !== -1) {
      save.style = idx;
      return 'equip';
    }
    var cost = BALL_STYLES[idx].cost;
    if (save.coins < cost) return 'poor';
    save.coins -= cost;
    save.styles.push(idx);
    save.style = idx;
    return 'buy';
  }

  function applyResult(save, res) {
    if (!res) return save;
    save.coins += Math.max(0, res.coins | 0);
    if (res.score > save.bestScore) save.bestScore = res.score;
    if (res.mode === 'endless') {
      if (res.score > save.bestEndless) save.bestEndless = res.score;
      if (res.wave > save.bestWave) save.bestWave = res.wave;
    } else if (res.won) {
      var idx = clamp((res.stage | 0) - 1, 0, STAGES.length - 1);
      if (save.stars[idx] === 0) save.clears++;
      if (res.stars > save.stars[idx]) save.stars[idx] = res.stars;
      if (res.stage >= save.unlocked && save.unlocked < STAGES.length) {
        save.unlocked = res.stage + 1;
      }
    }
    return save;
  }

  function totalStars(save) {
    var sum = 0;
    for (var i = 0; i < save.stars.length; i++) sum += save.stars[i];
    return sum;
  }

  function publicState(w, screen) {
    return {
      screen: screen,
      mode: w.mode,
      stage: w.stage,
      wave: w.wave,
      phase: screen === 'play' || screen === 'pause' ? w.phase : screen,
      waiting: w.waiting,
      paused: screen === 'pause',
      time: +w.time.toFixed(3),
      timeLeft: +w.timeLeft.toFixed(2),
      score: w.score,
      targetScore: w.mode === 'endless' ? w.waveGoal : w.targetScore,
      actions: w.actions,
      shotsFired: w.shotsFired,
      angle: +w.angle.toFixed(3),
      balls: w.balls.length,
      starsGot: w.starsGot,
      starTier: w.starTier,
      pegCombo: w.pegCombo,
      fever: w.feverT > 0,
      feverT: +w.feverT.toFixed(2),
      feverCharge: w.feverCharge,
      won: w.won,
      over: w.over,
      buckets: w.buckets.map(function (b) {
        return { x: Math.round(b.x), w: b.w, mult: b.mult, count: b.count };
      })
    };
  }

  return {
    W: W, H: H, WALL_L: WALL_L, WALL_R: WALL_R, CEIL_Y: CEIL_Y, FLOOR_Y: FLOOR_Y,
    CANNON_X: CANNON_X, CANNON_Y: CANNON_Y, MIN_ANGLE: MIN_ANGLE, MAX_ANGLE: MAX_ANGLE,
    BALL_R: BALL_R, MAX_BALLS: MAX_BALLS, STAGE_DURATION: STAGE_DURATION,
    FIRE_INTERVAL: FIRE_INTERVAL, FEVER_FIRE_INTERVAL: FEVER_FIRE_INTERVAL,
    FEVER_HITS: FEVER_HITS, FEVER_DURATION: FEVER_DURATION, SAVE_VERSION: SAVE_VERSION,
    RAINBOW: RAINBOW, BALL_STYLES: BALL_STYLES, STAGES: STAGES,
    create: create,
    step: step,
    previewArc: previewArc,
    muzzlePos: muzzlePos,
    loadSave: loadSave,
    buyItem: buyItem,
    applyResult: applyResult,
    totalStars: totalStars,
    publicState: publicState
  };
});

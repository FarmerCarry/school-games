/* Cannon Buckets (مدفع الكرات) — Pure deterministic physics & contraption engine.
 * Pure JS state machine: runs identically in browser and Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CB = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var WALL_L = 44, WALL_R = 1236, CEIL_Y = 44, FLOOR_Y = 744;
  var CANNON_X = 640, CANNON_Y = 96;
  var MIN_ANGLE = -1.20, MAX_ANGLE = 1.20;
  var AIM_SPEED = 1.85;
  var LAUNCH_SPEED = 770;
  var GRAVITY = 720;
  var BALL_R = 14;
  var MAX_BALLS = 28;
  var SAVE_VERSION = 1;

  var BALL_STYLES = [
    { id: 'berry', name: 'كرة التوت', icon: '🫐', cost: 0, fill: '#4d7cff', light: '#99baff', dark: '#2344b5', trail: '#7aa6ff' },
    { id: 'strawberry', name: 'كرة الفراولة', icon: '🍓', cost: 35, fill: '#ff4d79', light: '#ff9cb5', dark: '#b81f47', trail: '#ff80a1' },
    { id: 'star', name: 'كرة النجوم', icon: '⭐', cost: 75, fill: '#ffd23f', light: '#fff2a6', dark: '#c98a00', trail: '#ffe270' },
    { id: 'frog', name: 'كرة الضفدع', icon: '🐸', cost: 125, fill: '#4cd964', light: '#a2f2b0', dark: '#1e8c35', trail: '#7de890' },
    { id: 'galaxy', name: 'كرة المجرة', icon: '🌌', cost: 190, fill: '#8a52ff', light: '#d0b3ff', dark: '#461e9e', trail: '#b58cff' },
    { id: 'gold', name: 'الكرة الذهبية', icon: '👑', cost: 275, fill: '#ffb81c', light: '#fff6b8', dark: '#b36b00', trail: '#ffdf6b' }
  ];

  var BUCKET_THEMES = [
    { color: '#ff5c7a', accent: '#ff9eb0', dark: '#b82545', face: 'happy' },
    { color: '#33b5ff', accent: '#94dbff', dark: '#146cb3', face: 'silly' },
    { color: '#3ddc84', accent: '#9bf2c0', dark: '#19874c', face: 'wink' }
  ];

  var PEG_COLORS = ['#ff6b9d', '#ffb830', '#3ddc84', '#4cc9f0', '#b388ff', '#ff7b54'];

  // Helper builders for clean handcrafted stage layouts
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

  // 18 handcrafted contraption stages!
  var STAGES = [
    { // 1: Warm welcome — 1 big bucket, curved guide pegs, 2 stars
      name: 'البداية اللذيذة', shots: 6, burst: 3,
      buckets: [{ x: 640, need: 5, w: 144 }],
      pegs: pegArc(640, 290, 210, 90, 5, 0.25, Math.PI - 0.25, 22).concat([[420, 440, 22], [860, 440, 22]]),
      stars: [[520, 420], [760, 420]]
    },
    { // 2: Musical drum cascade
      name: 'طبول الموسيقى', shots: 6, burst: 3,
      buckets: [{ x: 640, need: 6, w: 138 }],
      pegs: pegRow(410, 870, 270, 4, 21).concat(pegRow(480, 800, 385, 3, 21)).concat([[330, 470, 22], [950, 470, 22]]),
      stars: [[640, 325], [440, 485], [840, 485]]
    },
    { // 3: Twin hungry buckets
      name: 'التوأم الجائع', shots: 7, burst: 3,
      buckets: [{ x: 400, need: 4, w: 134 }, { x: 880, need: 4, w: 134 }],
      pegs: [[640, 260, 26], [530, 330, 21], [750, 330, 21], [420, 410, 20], [860, 410, 20], [640, 430, 24], [250, 470, 22], [1030, 470, 22]],
      stars: [[400, 310], [880, 310], [640, 515]]
    },
    { // 4: Candy Windmill debut
      name: 'طاحونة الحلوى', shots: 7, burst: 3,
      buckets: [{ x: 640, need: 6, w: 136 }],
      pegs: [[340, 290, 22], [940, 290, 22], [430, 430, 21], [850, 430, 21], [270, 490, 22], [1010, 490, 22]],
      mills: [{ x: 640, y: 350, len: 108, blades: 4, speed: 1.55 }],
      stars: [[485, 290], [795, 290], [640, 500]]
    },
    { // 5: x2 Clone Gate debut!
      name: 'بوابة التضاعف ×2', shots: 6, burst: 3,
      buckets: [{ x: 430, need: 5, w: 132 }, { x: 850, need: 5, w: 132 }],
      pegs: [[640, 345, 24], [520, 430, 20], [760, 430, 20], [310, 450, 20], [970, 450, 20]],
      gates: [{ x: 640, y: 245, w: 136 }],
      stars: [[430, 355], [850, 355], [640, 465]]
    },
    { // 6: Spring Paddles debut!
      name: 'القفزة النطاطة', shots: 7, burst: 3,
      buckets: [{ x: 340, need: 5, w: 132 }, { x: 940, need: 5, w: 132 }],
      pegs: [[640, 250, 22], [500, 330, 20], [780, 330, 20], [640, 415, 20]],
      springs: [
        { x: 480, y: 500, w: 112, angle: -0.34, power: 680 },
        { x: 800, y: 500, w: 112, angle: 0.34, power: 680 }
      ],
      stars: [[340, 390], [940, 390], [640, 505]]
    },
    { // 7: Teleport Hoops debut!
      name: 'بوابة النقل السحري', shots: 7, burst: 3,
      buckets: [{ x: 960, need: 6, w: 136 }],
      pegs: [[640, 280, 22], [750, 345, 22], [860, 420, 22], [520, 370, 20], [410, 455, 20]],
      portals: [{ ax: 330, ay: 360, bx: 960, by: 260, r: 38, color: '#9c6bff' }],
      stars: [[330, 270], [960, 385], [640, 465]]
    },
    { // 8: Three Monster Party!
      name: 'حفلة الوحوش الثلاثة', shots: 8, burst: 3,
      buckets: [{ x: 290, need: 4, w: 124 }, { x: 640, need: 4, w: 124 }, { x: 990, need: 4, w: 124 }],
      pegs: [[465, 360, 22], [815, 360, 22], [640, 430, 20], [320, 460, 20], [960, 460, 20]],
      gates: [{ x: 465, y: 265, w: 116 }, { x: 815, y: 265, w: 116 }],
      stars: [[290, 355], [640, 310], [990, 355]]
    },
    { // 9: Twin Candy Windmills
      name: 'طاحونتان مرحتان', shots: 8, burst: 3,
      buckets: [{ x: 420, need: 5, w: 130 }, { x: 860, need: 5, w: 130 }],
      pegs: [[640, 240, 21], [640, 420, 21], [230, 420, 22], [1050, 420, 22]],
      mills: [
        { x: 440, y: 345, len: 94, blades: 4, speed: 1.7 },
        { x: 840, y: 345, len: 94, blades: 4, speed: -1.7 }
      ],
      springs: [{ x: 640, y: 525, w: 118, angle: 0, power: 690 }],
      stars: [[420, 490], [860, 490], [640, 330]]
    },
    { // 10: Sliding Monster Bucket debut!
      name: 'الدلو المتحرك', shots: 7, burst: 4,
      buckets: [{ x: 640, need: 7, w: 136, moveAmp: 230, moveSpd: 1.15 }],
      pegs: pegRow(340, 940, 310, 5, 20).concat(pegRow(420, 860, 435, 4, 20)),
      gates: [{ x: 640, y: 225, w: 126 }],
      stars: [[410, 370], [640, 370], [870, 370]]
    },
    { // 11: Cascade of Clone Gates
      name: 'شلال البوابات', shots: 7, burst: 3,
      buckets: [{ x: 360, need: 6, w: 128 }, { x: 920, need: 6, w: 128 }],
      pegs: [[640, 315, 22], [500, 420, 20], [780, 420, 20], [640, 490, 22], [220, 450, 20], [1060, 450, 20]],
      gates: [
        { x: 640, y: 225, w: 128 },
        { x: 410, y: 365, w: 110 },
        { x: 870, y: 365, w: 110 }
      ],
      stars: [[360, 470], [920, 470], [640, 405]]
    },
    { // 12: Star Portal Tunnel
      name: 'نفق النجوم', shots: 8, burst: 3,
      buckets: [{ x: 270, need: 5, w: 126 }, { x: 1010, need: 5, w: 126 }],
      pegs: [[640, 305, 24], [520, 430, 22], [760, 430, 22], [640, 505, 22]],
      portals: [
        { ax: 470, ay: 290, bx: 1010, by: 265, r: 36, color: '#a86bff' },
        { ax: 810, ay: 290, bx: 270, by: 265, r: 36, color: '#26d9b8' }
      ],
      stars: [[270, 415], [1010, 415], [640, 395]]
    },
    { // 13: Spring Trampoline Circus
      name: 'سيرك النوابض', shots: 8, burst: 3,
      buckets: [{ x: 310, need: 4, w: 124 }, { x: 640, need: 5, w: 124 }, { x: 970, need: 4, w: 124 }],
      pegs: [[475, 290, 20], [805, 290, 20], [640, 345, 22], [220, 385, 20], [1060, 385, 20]],
      springs: [
        { x: 375, y: 455, w: 104, angle: 0.28, power: 700 },
        { x: 640, y: 485, w: 110, angle: 0, power: 680 },
        { x: 905, y: 455, w: 104, angle: -0.28, power: 700 }
      ],
      stars: [[475, 385], [805, 385], [640, 245]]
    },
    { // 14: Treasure Windmill & Sliding Buckets
      name: 'طاحونة الكنز', shots: 8, burst: 4,
      buckets: [
        { x: 390, need: 5, w: 126, moveAmp: 95, moveSpd: 1.25 },
        { x: 890, need: 5, w: 126, moveAmp: 95, moveSpd: -1.25 }
      ],
      pegs: [[300, 300, 20], [980, 300, 20], [450, 445, 20], [830, 445, 20]],
      mills: [{ x: 640, y: 335, len: 118, blades: 4, speed: 2.0 }],
      gates: [{ x: 640, y: 205, w: 120 }],
      stars: [[500, 335], [780, 335], [640, 480]]
    },
    { // 15: Musical Pachinko Maze
      name: 'متاهة الطبول', shots: 8, burst: 4,
      buckets: [{ x: 280, need: 5, w: 124 }, { x: 640, need: 5, w: 124 }, { x: 1000, need: 5, w: 124 }],
      pegs: pegRow(290, 990, 255, 6, 19).concat(pegRow(360, 920, 355, 5, 19)).concat(pegRow(290, 990, 455, 6, 19)),
      gates: [{ x: 460, y: 305, w: 96 }, { x: 820, y: 305, w: 96 }],
      stars: [[640, 305], [430, 405], [850, 405]]
    },
    { // 16: Portal Vortex
      name: 'دوامة النقل', shots: 8, burst: 4,
      buckets: [{ x: 350, need: 6, w: 126 }, { x: 930, need: 6, w: 126 }],
      pegs: [[640, 470, 22], [230, 420, 20], [1050, 420, 20], [485, 430, 20], [795, 430, 20]],
      mills: [{ x: 640, y: 315, len: 100, blades: 4, speed: -1.85 }],
      portals: [
        { ax: 350, ay: 270, bx: 930, by: 370, r: 36, color: '#a86bff' },
        { ax: 930, ay: 270, bx: 350, by: 370, r: 36, color: '#26d9b8' }
      ],
      stars: [[640, 205], [350, 470], [930, 470]]
    },
    { // 17: Multiplication Challenge
      name: 'تحدي المضاعفة', shots: 8, burst: 3,
      buckets: [
        { x: 280, need: 5, w: 120 },
        { x: 640, need: 6, w: 122, moveAmp: 60, moveSpd: 1.4 },
        { x: 1000, need: 5, w: 120 }
      ],
      pegs: [[510, 260, 20], [770, 260, 20], [430, 385, 20], [850, 385, 20], [640, 415, 22]],
      gates: [{ x: 640, y: 230, w: 126 }, { x: 640, y: 335, w: 118 }],
      springs: [
        { x: 360, y: 495, w: 96, angle: -0.25, power: 680 },
        { x: 920, y: 495, w: 96, angle: 0.25, power: 680 }
      ],
      stars: [[450, 320], [830, 320], [640, 495]]
    },
    { // 18: Grand Contraption Finale!
      name: 'الحفلة الكبرى', shots: 9, burst: 4,
      buckets: [
        { x: 275, need: 6, w: 122 },
        { x: 640, need: 6, w: 124, moveAmp: 85, moveSpd: 1.3 },
        { x: 1005, need: 6, w: 122 }
      ],
      pegs: [[450, 375, 20], [830, 375, 20], [210, 455, 20], [1070, 455, 20], [640, 465, 20]],
      mills: [{ x: 640, y: 330, len: 96, blades: 4, speed: 1.9 }],
      gates: [{ x: 440, y: 245, w: 112 }, { x: 840, y: 245, w: 112 }],
      portals: [{ ax: 245, ay: 315, bx: 1035, by: 315, r: 35, color: '#a86bff' }],
      springs: [
        { x: 460, y: 505, w: 94, angle: 0.22, power: 670 },
        { x: 820, y: 505, w: 94, angle: -0.22, power: 670 }
      ],
      stars: [[640, 210], [440, 445], [840, 445]]
    }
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

  function makeEndlessLayout(w, wave) {
    var baseIdx = (wave - 1) % STAGES.length;
    var tpl = STAGES[(baseIdx + Math.floor(nextRng(w) * 3)) % STAGES.length];
    var extraNeed = Math.min(4, Math.floor((wave - 1) / 3));
    return {
      name: 'الموجة ' + wave,
      shots: wave === 1 ? 7 : 3,
      burst: wave >= 4 ? 4 : 3,
      buckets: tpl.buckets.map(function (b, idx) {
        return {
          x: b.x,
          need: Math.max(3, b.need - 1 + extraNeed),
          w: b.w,
          moveAmp: b.moveAmp || (wave >= 3 && idx === 0 && tpl.buckets.length === 1 ? 150 : 0),
          moveSpd: b.moveSpd || 1.2
        };
      }),
      pegs: tpl.pegs ? tpl.pegs.slice() : [],
      mills: tpl.mills ? tpl.mills.slice() : [],
      gates: tpl.gates ? tpl.gates.slice() : [],
      portals: tpl.portals ? tpl.portals.slice() : [],
      springs: tpl.springs ? tpl.springs.slice() : [],
      stars: tpl.stars ? tpl.stars.slice() : []
    };
  }

  function loadLayout(w, def, keepShots) {
    var dda = w.dda;
    var mouthMul = lerp(1.18, 0.96, dda);
    var millSpdMul = lerp(0.76, 1.14, dda);

    w.stageName = def.name;
    w.burstSize = def.burst || 3;
    if (keepShots) {
      w.shotsLeft = Math.min(10, w.shotsLeft + (def.shots || 3));
    } else {
      w.shotsLeft = def.shots || 6;
    }
    w.shotsMax = Math.max(w.shotsLeft, def.shots || 6);
    w.burstQueue = 0;
    w.burstTimer = 0;
    w.fireCd = 0;
    w.balls = [];
    w.combo = 0;
    w.starsGot = 0;
    w.totalFilled = 0;
    w.phase = 'play';
    w.phaseTimer = 0;

    w.buckets = def.buckets.map(function (b, i) {
      var theme = BUCKET_THEMES[i % BUCKET_THEMES.length];
      var bw = Math.round(clamp((b.w || 130) * mouthMul, 108, 168));
      return {
        id: i,
        baseX: b.x,
        x: b.x,
        y: 636,
        w: bw,
        h: 92,
        need: b.need,
        count: 0,
        full: false,
        color: theme.color,
        accent: theme.accent,
        dark: theme.dark,
        face: theme.face,
        moveAmp: b.moveAmp || 0,
        moveSpd: (b.moveSpd || 0) * lerp(0.8, 1.12, dda),
        phase: i * 1.7,
        chomp: 0,
        cheer: 0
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
        len: m.len || 100,
        blades: m.blades || 4,
        angle: m.angle || 0,
        speed: (m.speed || 1.5) * millSpdMul,
        thick: 11
      };
    });

    w.gates = (def.gates || []).map(function (g, i) {
      return {
        id: i + 1,
        x: g.x,
        y: g.y,
        w: g.w || 120,
        h: 24,
        flash: 0
      };
    });

    w.portals = (def.portals || []).map(function (p, i) {
      return {
        id: i,
        ax: p.ax,
        ay: p.ay,
        bx: p.bx,
        by: p.by,
        r: p.r || 36,
        color: p.color || '#a86bff',
        flashA: 0,
        flashB: 0
      };
    });

    w.springs = (def.springs || []).map(function (s, i) {
      return {
        id: i,
        x: s.x,
        y: s.y,
        w: s.w || 106,
        angle: s.angle || 0,
        power: s.power || 680,
        recoil: 0
      };
    });

    w.stars = (def.stars || []).map(function (st, i) {
      return {
        id: i,
        x: st[0],
        y: st[1],
        r: 22,
        got: false,
        popAnim: 0,
        phase: i * 1.1
      };
    });
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 2026) >>> 0;
    var dda = clamp(opts.dda != null ? opts.dda : 0.3, 0, 1);
    var mode = opts.mode === 'endless' ? 'endless' : 'stage';
    var stage = clamp((opts.stage | 0) || 1, 1, STAGES.length);
    var style = clamp(opts.style | 0, 0, BALL_STYLES.length - 1);

    var w = {
      seed: seed,
      rng: seed || 1,
      demo: !!opts.demo,
      mode: mode,
      stage: stage,
      wave: 1,
      stageName: '',
      dda: dda,
      style: style,
      phase: 'play', // 'play' | 'celebrate' | 'over'
      phaseTimer: 0,
      time: 0,
      animTime: 0,
      score: 0,
      actions: 0,
      shotsFired: 0,
      shotsLeft: 6,
      shotsMax: 6,
      burstSize: 3,
      burstQueue: 0,
      burstTimer: 0,
      burstAngle: 0,
      fireCd: 0,
      angle: 0,
      recoil: 0,
      combo: 0,
      bestCombo: 0,
      starsGot: 0,
      totalFilled: 0,
      ballsCaught: 0,
      ballsMissed: 0,
      nextBallId: 0,
      demoFireT: 0.7,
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

  function spawnBall(w, angle, spread) {
    if (w.balls.length >= MAX_BALLS) return null;
    var a = clamp(angle + spread, MIN_ANGLE - 0.08, MAX_ANGLE + 0.08);
    var m = muzzlePos(a);
    var b = {
      id: ++w.nextBallId,
      x: m.x,
      y: m.y,
      vx: Math.sin(a) * LAUNCH_SPEED,
      vy: Math.cos(a) * LAUNCH_SPEED,
      r: BALL_R,
      rot: 0,
      vrot: (spread * 18) || 3,
      squashX: 1.24,
      squashY: 0.78,
      age: 0,
      stallT: 0,
      portalCd: 0,
      usedGates: {},
      cloned: false,
      trail: []
    };
    w.balls.push(b);
    return b;
  }

  function triggerFire(w, evs) {
    if (w.phase !== 'play') return false;
    if (w.shotsLeft <= 0 || w.fireCd > 0 || w.burstQueue > 0) return false;
    w.shotsLeft--;
    w.shotsFired++;
    w.burstQueue = w.burstSize;
    w.burstTimer = 0;
    w.burstAngle = w.angle;
    w.fireCd = 0.42;
    w.combo = 0;
    w.recoil = 1.0;
    if (!w.demo) w.actions++;
    evs.push({ type: 'fire', x: CANNON_X, y: CANNON_Y, angle: w.angle, shotsLeft: w.shotsLeft });
    return true;
  }

  // Segment-circle collision helper (for windmills & spring paddles)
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
      ball.vrot = clamp((ball.vx * 0.025), -14, 14);
      ball.squashX = 1.24;
      ball.squashY = 0.78;
    }
    return { x: cx, y: cy, t: t, nx: nx, ny: ny };
  }

  function allBucketsFull(w) {
    for (var i = 0; i < w.buckets.length; i++) {
      if (!w.buckets[i].full) return false;
    }
    return w.buckets.length > 0;
  }

  function calcStars(w) {
    var stars = 1;
    var totalSt = w.stars.length;
    if (w.shotsLeft >= 1 || (totalSt > 0 && w.starsGot >= Math.ceil(totalSt / 2))) stars = 2;
    if (w.shotsLeft >= 3 || (w.shotsLeft >= 2 && (totalSt === 0 || w.starsGot >= Math.max(1, totalSt - 1))) || (totalSt > 0 && w.starsGot === totalSt && w.shotsLeft >= 1)) {
      stars = 3;
    }
    return stars;
  }

  function finishRound(w, won, evs) {
    w.phase = 'over';
    w.over = true;
    w.won = won;
    var stars = won && w.mode === 'stage' ? calcStars(w) : 0;
    if (won && w.mode === 'stage') {
      w.score += w.shotsLeft * 120;
    }
    var coins;
    if (w.mode === 'endless') {
      coins = 10 + Math.min(80, Math.floor(w.score / 80)) + (w.wave - 1) * 8;
    } else if (won) {
      coins = 14 + stars * 10 + w.starsGot * 5;
    } else {
      coins = 6 + Math.min(18, w.totalFilled * 2) + w.starsGot * 4;
    }
    w.result = {
      won: won,
      mode: w.mode,
      stage: w.stage,
      wave: w.wave,
      stars: stars,
      starsGot: w.starsGot,
      score: w.score,
      coins: coins,
      shotsLeft: w.shotsLeft,
      shotsFired: w.shotsFired,
      bestCombo: w.bestCombo,
      ballsCaught: w.ballsCaught,
      ballsMissed: w.ballsMissed
    };
    evs.push({ type: 'roundEnd', result: w.result });
  }

  function stepBalls(w, dt, evs) {
    var magnetStr = lerp(330, 50, w.dda);
    for (var i = w.balls.length - 1; i >= 0; i--) {
      var b = w.balls[i];
      b.age += dt;
      b.portalCd = Math.max(0, b.portalCd - dt);
      b.squashX = lerp(b.squashX, 1, Math.min(1, dt * 11));
      b.squashY = lerp(b.squashY, 1, Math.min(1, dt * 11));

      // Gravity + gentle air drag
      b.vy += GRAVITY * dt;
      b.vx *= Math.pow(0.9985, dt * 60);

      // Forgiving mouth magnet just above unfilled buckets
      if (b.vy > 0 && b.y > 515 && b.y < 630) {
        for (var bi = 0; bi < w.buckets.length; bi++) {
          var bk = w.buckets[bi];
          if (bk.full) continue;
          var mdx = bk.x - b.x;
          if (Math.abs(mdx) < bk.w * 0.72) {
            b.vx += clamp(mdx * 2.2, -magnetStr, magnetStr) * dt;
            break;
          }
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vrot * dt;

      // Compact trail
      if (b.age > 0.02) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 7) b.trail.shift();
      }

      // Arena walls & ceiling
      if (b.x - b.r < WALL_L) {
        b.x = WALL_L + b.r;
        b.vx = Math.abs(b.vx) * 0.84;
        b.squashX = 0.8; b.squashY = 1.22;
        evs.push({ type: 'wall', x: WALL_L, y: b.y });
      } else if (b.x + b.r > WALL_R) {
        b.x = WALL_R - b.r;
        b.vx = -Math.abs(b.vx) * 0.84;
        b.squashX = 0.8; b.squashY = 1.22;
        evs.push({ type: 'wall', x: WALL_R, y: b.y });
      }
      if (b.y - b.r < CEIL_Y) {
        b.y = CEIL_Y + b.r;
        b.vy = Math.abs(b.vy) * 0.78;
      }

      // Musical Drum Pegs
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
            var imp = Math.max(250, -pvn * 0.86);
            b.vx += pnx * (imp - pvn);
            b.vy += pny * (imp - pvn);
            // Tiny horizontal kick if dead-center on top so balls never balance forever
            if (Math.abs(pnx) < 0.08 && pny < -0.9) {
              b.vx += (b.id % 2 === 0 ? 1 : -1) * 75;
            }
            b.vrot = clamp(b.vx * 0.025, -14, 14);
            b.squashX = 1.26; b.squashY = 0.76;
            peg.hitAnim = 1.0;
            peg.hits++;
            w.combo++;
            if (w.combo > w.bestCombo) w.bestCombo = w.combo;
            if (!w.demo) w.score += 10 * Math.min(5, w.combo);
            evs.push({ type: 'peg', x: peg.x, y: peg.y, combo: w.combo, noteIdx: peg.noteIdx, color: peg.color });
          }
        }
      }

      // Spinning Candy Windmills
      for (var mi = 0; mi < w.mills.length; mi++) {
        var mill = w.mills[mi];
        // Center hub bounce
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
        // Blades
        var stepA = (Math.PI * 2) / mill.blades;
        for (var k = 0; k < mill.blades; k++) {
          var ba = mill.angle + k * stepA;
          var ex = mill.x + Math.cos(ba) * mill.len;
          var ey = mill.y + Math.sin(ba) * mill.len;
          // Tangential blade velocity at mid-span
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
          if (!w.demo) w.score += 15;
          evs.push({ type: 'spring', x: hitSp.x, y: hitSp.y });
        }
      }

      // x2 Clone Gates
      for (var gi = 0; gi < w.gates.length; gi++) {
        var gate = w.gates[gi];
        if (!b.usedGates[gate.id] && Math.abs(b.x - gate.x) < gate.w * 0.5 + b.r * 0.4 && Math.abs(b.y - gate.y) < gate.h * 0.5 + b.r * 0.4) {
          b.usedGates[gate.id] = true;
          gate.flash = 1.0;
          if (!w.demo) w.score += 25;
          if (w.balls.length < MAX_BALLS) {
            var cloneUsed = {};
            for (var key in b.usedGates) cloneUsed[key] = b.usedGates[key];
            var kick = 88;
            var clone = {
              id: ++w.nextBallId,
              x: b.x + 8,
              y: b.y + 4,
              vx: b.vx + kick,
              vy: Math.max(b.vy, 120),
              r: BALL_R,
              rot: b.rot,
              vrot: -b.vrot,
              squashX: 1.25,
              squashY: 0.78,
              age: 0,
              stallT: 0,
              portalCd: b.portalCd,
              usedGates: cloneUsed,
              cloned: true,
              trail: []
            };
            b.vx -= kick * 0.65;
            w.balls.push(clone);
          }
          evs.push({ type: 'clone', x: gate.x, y: gate.y });
        }
      }

      // Teleport Hoops
      if (b.portalCd <= 0) {
        for (var ti = 0; ti < w.portals.length; ti++) {
          var pr = w.portals[ti];
          var dA = Math.hypot(b.x - pr.ax, b.y - pr.ay);
          var dB = Math.hypot(b.x - pr.bx, b.y - pr.by);
          if (dA < pr.r + b.r * 0.35) {
            b.x = pr.bx;
            b.y = pr.by;
            b.vy = Math.max(b.vy, 220);
            b.portalCd = 0.48;
            b.trail.length = 0;
            pr.flashA = 1.0;
            pr.flashB = 1.0;
            if (!w.demo) w.score += 20;
            evs.push({ type: 'portal', x: pr.bx, y: pr.by, fromX: pr.ax, fromY: pr.ay, color: pr.color });
            break;
          } else if (dB < pr.r + b.r * 0.35) {
            b.x = pr.ax;
            b.y = pr.ay;
            b.vy = Math.max(b.vy, 220);
            b.portalCd = 0.48;
            b.trail.length = 0;
            pr.flashA = 1.0;
            pr.flashB = 1.0;
            if (!w.demo) w.score += 20;
            evs.push({ type: 'portal', x: pr.ax, y: pr.ay, fromX: pr.bx, fromY: pr.by, color: pr.color });
            break;
          }
        }
      }

      // Golden Bonus Stars
      for (var sti = 0; sti < w.stars.length; sti++) {
        var st = w.stars[sti];
        if (!st.got && Math.hypot(b.x - st.x, b.y - st.y) < b.r + st.r + 4) {
          st.got = true;
          st.popAnim = 1.0;
          w.starsGot++;
          if (!w.demo) w.score += 100;
          evs.push({ type: 'star', x: st.x, y: st.y, idx: w.starsGot });
        }
      }

      // Clamp max velocity so physics never tunnels
      var spSq = b.vx * b.vx + b.vy * b.vy;
      if (spSq > 1150 * 1150) {
        var sc = 1150 / Math.sqrt(spSq);
        b.vx *= sc; b.vy *= sc;
      }

      // Anti-stall nudge
      if (spSq < 60 * 60) {
        b.stallT += dt;
        if (b.stallT > 1.1) {
          b.stallT = 0;
          b.vy += 180;
          b.vx += (b.id % 2 === 0 ? 1 : -1) * 140;
        }
      } else {
        b.stallT = 0;
      }

      // Hungry Monster Bucket rim bounce & mouth catch!
      var caught = false;
      for (var kb = 0; kb < w.buckets.length; kb++) {
        var bkt = w.buckets[kb];
        var halfW = bkt.w * 0.5;
        var rimY = bkt.y - bkt.h * 0.42;

        // Left & right rim bumpers (rounded lips)
        var rims = [bkt.x - halfW, bkt.x + halfW];
        for (var ri = 0; ri < 2; ri++) {
          var rdx = b.x - rims[ri], rdy = b.y - rimY;
          var rd = Math.sqrt(rdx * rdx + rdy * rdy) || 0.001;
          var rMin = b.r + 8;
          if (rd < rMin) {
            var rnx = rdx / rd, rny = rdy / rd;
            b.x = rims[ri] + rnx * (rMin + 0.5);
            b.y = rimY + rny * (rMin + 0.5);
            var rvn = b.vx * rnx + b.vy * rny;
            if (rvn < 0) {
              b.vx -= 1.65 * rvn * rnx;
              b.vy -= 1.65 * rvn * rny;
            }
          }
        }

        // Catch inside mouth!
        if (Math.abs(b.x - bkt.x) < halfW - 3 && b.y > rimY + 2 && b.y < bkt.y + bkt.h * 0.42 && b.vy > -60) {
          caught = true;
          bkt.chomp = 1.0;
          w.ballsCaught++;
          if (!bkt.full) {
            bkt.count++;
            w.totalFilled++;
            if (!w.demo) w.score += 50 + Math.min(5, w.combo) * 10;
            evs.push({ type: 'bucket', x: bkt.x, y: rimY, bucketId: bkt.id, count: bkt.count, need: bkt.need, color: bkt.color });
            if (bkt.count >= bkt.need) {
              bkt.full = true;
              bkt.cheer = 1.0;
              if (!w.demo) w.score += 200;
              evs.push({ type: 'bucketFull', x: bkt.x, y: rimY - 12, bucketId: bkt.id, color: bkt.color });
            }
          } else {
            if (!w.demo) w.score += 35;
            evs.push({ type: 'bucketBonus', x: bkt.x, y: rimY, bucketId: bkt.id, color: bkt.color });
          }
          break;
        }
      }

      if (caught) {
        w.balls.splice(i, 1);
      } else if (b.y - b.r > FLOOR_Y || b.age > 11) {
        w.ballsMissed++;
        w.balls.splice(i, 1);
        evs.push({ type: 'miss', x: clamp(b.x, WALL_L + 30, WALL_R - 30), y: H - 16 });
      }
    }
  }

  // Lightweight deterministic trajectory preview arc (extended for beginners via DDA!)
  function previewArc(w) {
    var dots = [];
    var count = Math.round(lerp(24, 12, w.dda));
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

      if (x - BALL_R < WALL_L) { x = WALL_L + BALL_R; vx = Math.abs(vx) * 0.84; bounced = true; }
      else if (x + BALL_R > WALL_R) { x = WALL_R - BALL_R; vx = -Math.abs(vx) * 0.84; bounced = true; }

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
              var imp = Math.max(250, -vn * 0.86);
              vx += nx * (imp - vn);
              vy += ny * (imp - vn);
              bounced = true;
            }
            break;
          }
        }
      }

      if (s % 2 === 1) {
        dots.push({ x: x, y: y, bounced: bounced });
      }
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
    if (!w.demo) w.time += dt;
    w.recoil = Math.max(0, w.recoil - dt * 4.5);
    w.fireCd = Math.max(0, w.fireCd - dt);

    // Update contraption animations (windmills, moving buckets, hit flashes)
    for (var mi = 0; mi < w.mills.length; mi++) {
      w.mills[mi].angle += w.mills[mi].speed * dt;
    }
    for (var bi = 0; bi < w.buckets.length; bi++) {
      var bk = w.buckets[bi];
      if (bk.moveAmp > 0) {
        bk.phase += bk.moveSpd * dt;
        bk.x = clamp(bk.baseX + Math.sin(bk.phase) * bk.moveAmp, WALL_L + bk.w * 0.55, WALL_R - bk.w * 0.55);
      }
      bk.chomp = Math.max(0, bk.chomp - dt * 3.2);
      bk.cheer = Math.max(0, bk.cheer - dt * 1.4);
    }
    for (var pi = 0; pi < w.pegs.length; pi++) {
      w.pegs[pi].hitAnim = Math.max(0, w.pegs[pi].hitAnim - dt * 3.8);
    }
    for (var gi = 0; gi < w.gates.length; gi++) {
      w.gates[gi].flash = Math.max(0, w.gates[gi].flash - dt * 3.2);
    }
    for (var ti = 0; ti < w.portals.length; ti++) {
      w.portals[ti].flashA = Math.max(0, w.portals[ti].flashA - dt * 3.0);
      w.portals[ti].flashB = Math.max(0, w.portals[ti].flashB - dt * 3.0);
    }
    for (var si = 0; si < w.springs.length; si++) {
      w.springs[si].recoil = Math.max(0, w.springs[si].recoil - dt * 4.5);
    }
    for (var sti = 0; sti < w.stars.length; sti++) {
      w.stars[sti].popAnim = Math.max(0, w.stars[sti].popAnim - dt * 2.8);
    }

    // Celebrate phase (short cheerful beat before stage result or next endless wave)
    if (w.phase === 'celebrate') {
      w.phaseTimer -= dt;
      stepBalls(w, dt, evs);
      if (w.phaseTimer <= 0) {
        if (w.mode === 'endless') {
          w.wave++;
          loadLayout(w, makeEndlessLayout(w, w.wave), true);
          evs.push({ type: 'nextWave', wave: w.wave });
        } else {
          finishRound(w, true, evs);
        }
      }
      return evs;
    }

    // Demo attract AI on title screen (pure visual candy, never increments actions/score!)
    if (w.demo) {
      w.angle = Math.sin(w.animTime * 0.95) * 0.78;
      w.demoFireT -= dt;
      if (w.demoFireT <= 0) {
        if (w.shotsLeft <= 0 || allBucketsFull(w)) {
          loadLayout(w, STAGES[(Math.floor(w.animTime / 7) % 6)], false);
        }
        triggerFire(w, evs);
        w.demoFireT = 2.0;
      }
    } else {
      // Real player aiming & firing
      var aimDir = input.aimDir | 0;
      if (aimDir !== 0) {
        w.angle = clamp(w.angle + aimDir * AIM_SPEED * dt, MIN_ANGLE, MAX_ANGLE);
        w.actions++;
      } else if (input.aimX != null && input.aimY != null) {
        var targetA = clamp(Math.atan2(input.aimX - CANNON_X, Math.max(40, input.aimY - CANNON_Y)), MIN_ANGLE, MAX_ANGLE);
        if (Math.abs(targetA - w.angle) > 0.004) {
          w.angle = targetA;
          if (input.aimMoved) w.actions++;
        }
      }
      if (input.fire) {
        triggerFire(w, evs);
      }
    }

    // Drain burst queue (streams 3-4 bouncy balls per shot!)
    if (w.burstQueue > 0) {
      w.burstTimer -= dt;
      if (w.burstTimer <= 0) {
        var idx = w.burstSize - w.burstQueue;
        var mid = (w.burstSize - 1) * 0.5;
        var spread = (idx - mid) * 0.032;
        spawnBall(w, w.burstAngle, spread);
        w.burstQueue--;
        w.burstTimer = 0.072;
        evs.push({ type: 'popBall', x: CANNON_X, y: CANNON_Y + 48 });
      }
    }

    stepBalls(w, dt, evs);

    // Check stage win / wave clear or out of shots
    if (!w.demo) {
      if (allBucketsFull(w)) {
        w.phase = 'celebrate';
        w.phaseTimer = w.mode === 'endless' ? 0.85 : 0.65;
        evs.push({ type: 'stageClear', stage: w.stage, wave: w.wave, endless: w.mode === 'endless' });
      } else if (w.shotsLeft <= 0 && w.burstQueue === 0 && w.balls.length === 0) {
        finishRound(w, false, evs);
      }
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
      clears: 0
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return d;
    d.coins = Math.max(0, raw.coins | 0);
    d.unlocked = clamp((raw.unlocked | 0) || 1, 1, STAGES.length);
    d.bestScore = Math.max(0, raw.bestScore | 0);
    d.bestEndless = Math.max(0, raw.bestEndless | 0);
    d.bestWave = Math.max(0, raw.bestWave | 0);
    d.clears = Math.max(0, raw.clears | 0);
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
      paused: screen === 'pause',
      time: +w.time.toFixed(3),
      score: w.score,
      actions: w.actions,
      shotsLeft: w.shotsLeft,
      shotsFired: w.shotsFired,
      angle: +w.angle.toFixed(3),
      balls: w.balls.length,
      starsGot: w.starsGot,
      combo: w.combo,
      won: w.won,
      over: w.over,
      buckets: w.buckets.map(function (b) {
        return { x: Math.round(b.x), count: b.count, need: b.need, full: b.full };
      })
    };
  }

  return {
    W: W, H: H, WALL_L: WALL_L, WALL_R: WALL_R, CEIL_Y: CEIL_Y, FLOOR_Y: FLOOR_Y,
    CANNON_X: CANNON_X, CANNON_Y: CANNON_Y, MIN_ANGLE: MIN_ANGLE, MAX_ANGLE: MAX_ANGLE,
    BALL_R: BALL_R, MAX_BALLS: MAX_BALLS, SAVE_VERSION: SAVE_VERSION,
    BALL_STYLES: BALL_STYLES, STAGES: STAGES,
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

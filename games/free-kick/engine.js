/* Free Kick Stars 3D (ركلة البطولة) — Pure 3D free-kick physics, AI & modes engine.
 * Classic IIFE script: zero DOM, zero network, zero telemetry/audio side effects. */
(function (root) {
  'use strict';

  var FIXED_DT = 1 / 120;
  var GRAVITY = 14.5;
  var DRAG = 0.18;
  var MAGNUS_K = 0.36;
  var WIND_ACCEL = 1.35;
  var CELEBRATE_GOAL_S = 1.1;
  var CELEBRATE_MISS_S = 0.95;

  var GOAL = {
    halfW: 3.66,
    height: 2.44,
    depth: 2.2,
    postR: 0.09,
    ballR: 0.24
  };

  var WORLDS = [
    { id: 0, name: 'ملعب المدرسة', theme: 'school' },
    { id: 1, name: 'حديقة الأبطال', theme: 'park' },
    { id: 2, name: 'ملعب الغروب', theme: 'sunset' },
    { id: 3, name: 'ساحة النيون', theme: 'neon' },
    { id: 4, name: 'نهائي الكأس', theme: 'final' }
  ];

  var BALL_SKINS = [
    { id: 'classic', name: 'الكرة الكلاسيكية', cost: 0, colors: ['#ffffff', '#1e272e', '#38bdf8'], fx: 'classic' },
    { id: 'gold', name: 'كرة الذهب', cost: 60, colors: ['#ffd32a', '#ff9f1a', '#ffeaa7'], fx: 'gold' },
    { id: 'neon', name: 'كرة النيون', cost: 120, colors: ['#00f5d4', '#7b2cbf', '#00bbf9'], fx: 'neon' },
    { id: 'melon', name: 'كرة البطيخ', cost: 180, colors: ['#2ed573', '#ff4757', '#7bed9f'], fx: 'melon' },
    { id: 'dragon', name: 'كرة التنين', cost: 260, colors: ['#ff4d4d', '#ff9f1a', '#fffa65'], fx: 'dragon' },
    { id: 'galaxy', name: 'كرة المجرّة', cost: 360, colors: ['#5f27cd', '#48dbfb', '#ff9ff3'], fx: 'galaxy' }
  ];

  function mkWall(offsetX, behavior, width, height) {
    return {
      offsetX: offsetX,
      behavior: behavior || 'still',
      width: width || 0.64,
      height: height || 1.68
    };
  }

  function mkTarget(x, y, r, mult, moveAmpX, moveAmpY, speed) {
    return {
      x: x,
      y: y,
      r: r || 0.6,
      mult: mult || 2,
      moveAmpX: moveAmpX || 0,
      moveAmpY: moveAmpY || 0,
      speed: speed || 0
    };
  }

  var RAW_LEVELS = [
    // World 0: ملعب المدرسة ('school') — welcoming corners, slow rookie keeper, no wall on w1-1
    {
      title: 'ركلة البداية',
      thresholds: [100, 260, 460],
      spot: { x: 0, z: 17.5 },
      wind: 0,
      wall: [],
      keeper: { speed: 2.15, reach: 0.8, reaction: 0.36, fakeout: 0 },
      targets: [mkTarget(-2.45, 1.35, 0.72, 2, 0, 0, 0), mkTarget(2.45, 1.35, 0.72, 2, 0, 0, 0)]
    },
    {
      title: 'الزاويتان الذهبيتان',
      thresholds: [100, 280, 490],
      spot: { x: -1.4, z: 18.2 },
      wind: 0,
      wall: [mkWall(0, 'still', 0.62, 1.56)],
      keeper: { speed: 2.4, reach: 0.86, reaction: 0.33, fakeout: 0 },
      targets: [mkTarget(2.5, 1.55, 0.68, 2, 0, 0, 0), mkTarget(-2.55, 1.25, 0.66, 2, 0, 0, 0)]
    },
    {
      title: 'فوق الحائط',
      thresholds: [100, 300, 520],
      spot: { x: 1.6, z: 19.0 },
      wind: 0,
      wall: [mkWall(-0.34, 'still', 0.62, 1.58), mkWall(0.34, 'still', 0.62, 1.58)],
      keeper: { speed: 2.65, reach: 0.9, reaction: 0.3, fakeout: 0.05 },
      targets: [mkTarget(2.35, 1.85, 0.66, 2, 0, 0, 0), mkTarget(-2.45, 1.45, 0.64, 2, 0, 0, 0)]
    },
    // World 1: حديقة الأبطال ('park') — gentle breeze, first banana curves & jumping mascots
    {
      title: 'نسيم الحديقة',
      thresholds: [150, 320, 550],
      spot: { x: 0, z: 19.5 },
      wind: 0.85,
      wall: [mkWall(-0.35, 'still', 0.64, 1.64), mkWall(0.35, 'still', 0.64, 1.64)],
      keeper: { speed: 2.95, reach: 0.95, reaction: 0.27, fakeout: 0.08 },
      targets: [mkTarget(-2.55, 1.6, 0.64, 2, 0, 0.28, 1.8), mkTarget(2.55, 1.6, 0.64, 2, 0, 0.28, 1.8)]
    },
    {
      title: 'ركلة الموز',
      thresholds: [150, 340, 580],
      spot: { x: -2.6, z: 20.0 },
      wind: -1.1,
      wall: [mkWall(-0.55, 'still', 0.64, 1.68), mkWall(0.12, 'still', 0.64, 1.68)],
      keeper: { speed: 3.15, reach: 0.98, reaction: 0.25, fakeout: 0.12 },
      targets: [mkTarget(-2.65, 1.75, 0.62, 3, 0, 0, 0), mkTarget(2.5, 1.35, 0.62, 2, 0.3, 0, 1.9)]
    },
    {
      title: 'الحائط القافز',
      thresholds: [150, 350, 600],
      spot: { x: 2.3, z: 20.5 },
      wind: 1.25,
      wall: [mkWall(-0.15, 'jump', 0.64, 1.66), mkWall(0.52, 'jump', 0.64, 1.66)],
      keeper: { speed: 3.35, reach: 1.0, reaction: 0.23, fakeout: 0.15 },
      targets: [mkTarget(2.65, 1.8, 0.6, 3, 0, 0.25, 2.0), mkTarget(-2.5, 1.5, 0.6, 2, 0, 0, 0)]
    },
    // World 2: ملعب الغروب ('sunset') — crosswinds, sliding defenders & foam shields
    {
      title: 'رياح الغروب',
      thresholds: [180, 370, 620],
      spot: { x: -3.0, z: 21.0 },
      wind: 1.75,
      wall: [mkWall(-0.68, 'still', 0.64, 1.68), mkWall(0, 'jump', 0.64, 1.68), mkWall(0.68, 'still', 0.64, 1.68)],
      keeper: { speed: 3.55, reach: 1.04, reaction: 0.21, fakeout: 0.18 },
      targets: [mkTarget(2.6, 1.8, 0.58, 3, 0, 0.32, 2.1), mkTarget(-2.6, 1.4, 0.58, 2, 0.28, 0, 2.0)]
    },
    {
      title: 'الممرّ المتحرّك',
      thresholds: [180, 380, 640],
      spot: { x: 0, z: 21.5 },
      wind: -1.65,
      wall: [mkWall(-0.65, 'slide', 0.64, 1.68), mkWall(0.65, 'slide', 0.64, 1.68)],
      keeper: { speed: 3.7, reach: 1.06, reaction: 0.2, fakeout: 0.22 },
      targets: [mkTarget(-2.7, 1.82, 0.58, 3, 0.25, 0.2, 2.2), mkTarget(2.7, 1.82, 0.58, 3, 0.25, 0.2, 2.2)]
    },
    {
      title: 'درع الغروب',
      thresholds: [180, 400, 660],
      spot: { x: 3.1, z: 22.0 },
      wind: 2.05,
      wall: [mkWall(-0.68, 'jump', 0.64, 1.68), mkWall(0, 'shield', 0.72, 1.76), mkWall(0.68, 'jump', 0.64, 1.68)],
      keeper: { speed: 3.9, reach: 1.08, reaction: 0.19, fakeout: 0.25 },
      targets: [mkTarget(2.7, 1.88, 0.56, 3, 0, 0.28, 2.3), mkTarget(-2.65, 1.55, 0.58, 2, 0.3, 0, 2.1)]
    },
    // World 3: ساحة النيون ('neon') — night floodlights, curve corridors & quick keeper
    {
      title: 'قوس النيون',
      thresholds: [200, 410, 680],
      spot: { x: -3.5, z: 22.5 },
      wind: -2.35,
      wall: [mkWall(-0.7, 'shield', 0.72, 1.76), mkWall(0, 'jump', 0.64, 1.7), mkWall(0.68, 'still', 0.64, 1.7)],
      keeper: { speed: 4.1, reach: 1.11, reaction: 0.17, fakeout: 0.28 },
      targets: [mkTarget(-2.75, 1.88, 0.56, 3, 0, 0.3, 2.4), mkTarget(2.65, 1.7, 0.56, 3, 0.32, 0, 2.3)]
    },
    {
      title: 'إعصار الأضواء',
      thresholds: [200, 420, 700],
      spot: { x: 3.5, z: 23.0 },
      wind: 2.65,
      wall: [mkWall(-0.72, 'slide', 0.64, 1.7), mkWall(0, 'shield', 0.72, 1.78), mkWall(0.72, 'slide', 0.64, 1.7)],
      keeper: { speed: 4.25, reach: 1.13, reaction: 0.16, fakeout: 0.32 },
      targets: [mkTarget(2.75, 1.9, 0.55, 3, 0.26, 0.24, 2.5), mkTarget(-2.7, 1.75, 0.55, 3, 0.26, 0.24, 2.5)]
    },
    {
      title: 'المقصّ المضيء',
      thresholds: [200, 440, 720],
      spot: { x: 0, z: 23.5 },
      wind: -2.85,
      wall: [
        mkWall(-0.84, 'jump', 0.58, 1.68),
        mkWall(-0.28, 'shield', 0.62, 1.74),
        mkWall(0.28, 'shield', 0.62, 1.74),
        mkWall(0.84, 'jump', 0.58, 1.68)
      ],
      keeper: { speed: 4.4, reach: 1.15, reaction: 0.15, fakeout: 0.35 },
      targets: [mkTarget(-2.8, 1.92, 0.54, 3, 0, 0.25, 2.6), mkTarget(2.8, 1.92, 0.54, 3, 0, 0.25, 2.6)]
    },
    // World 4: نهائي الكأس ('final') — grand stadium curve puzzles & gusting wind
    {
      title: 'بوابة النهائي',
      thresholds: [200, 450, 740],
      spot: { x: -3.85, z: 24.0 },
      wind: 3.05,
      wall: [
        mkWall(-0.84, 'jump', 0.58, 1.7),
        mkWall(-0.28, 'shield', 0.62, 1.76),
        mkWall(0.28, 'jump', 0.58, 1.7),
        mkWall(0.84, 'slide', 0.58, 1.7)
      ],
      keeper: { speed: 4.55, reach: 1.17, reaction: 0.14, fakeout: 0.38 },
      targets: [mkTarget(-2.8, 1.92, 0.54, 3, 0.24, 0.24, 2.7), mkTarget(2.75, 1.85, 0.54, 3, 0.28, 0.2, 2.7)]
    },
    {
      title: 'عاصفة الأبطال',
      thresholds: [200, 460, 760],
      spot: { x: 3.85, z: 24.5 },
      wind: -3.25,
      wall: [
        mkWall(-0.84, 'slide', 0.58, 1.7),
        mkWall(-0.28, 'shield', 0.62, 1.76),
        mkWall(0.28, 'shield', 0.62, 1.76),
        mkWall(0.84, 'jump', 0.58, 1.7)
      ],
      keeper: { speed: 4.7, reach: 1.19, reaction: 0.13, fakeout: 0.42 },
      targets: [mkTarget(2.82, 1.94, 0.53, 3, 0.25, 0.25, 2.8), mkTarget(-2.82, 1.94, 0.53, 3, 0.25, 0.25, 2.8)]
    },
    {
      title: 'أسطورة الكأس',
      thresholds: [200, 480, 790],
      spot: { x: 0, z: 25.0 },
      wind: 3.45,
      wall: [
        mkWall(-1.12, 'jump', 0.58, 1.7),
        mkWall(-0.56, 'slide', 0.58, 1.7),
        mkWall(0, 'shield', 0.64, 1.78),
        mkWall(0.56, 'slide', 0.58, 1.7),
        mkWall(1.12, 'jump', 0.58, 1.7)
      ],
      keeper: { speed: 4.85, reach: 1.21, reaction: 0.12, fakeout: 0.45 },
      targets: [
        mkTarget(-2.85, 1.95, 0.52, 3, 0.22, 0.22, 2.9),
        mkTarget(2.85, 1.95, 0.52, 3, 0.22, 0.22, 2.9),
        mkTarget(0, 1.98, 0.48, 3, 0.45, 0, 3.0)
      ]
    }
  ];

  var LEVELS = RAW_LEVELS.map(function (raw, idx) {
    var worldIdx = Math.floor(idx / 3);
    var stageNum = (idx % 3) + 1;
    var w = WORLDS[worldIdx];
    return {
      index: idx,
      world: worldIdx,
      stage: stageNum,
      id: 'w' + (worldIdx + 1) + '-' + stageNum,
      theme: w.theme,
      worldName: w.name,
      title: raw.title,
      kicks: 5,
      starThresholds: raw.thresholds.slice(),
      spot: { x: raw.spot.x, z: raw.spot.z },
      wind: raw.wind,
      wall: raw.wall.map(function (d) {
        return { offsetX: d.offsetX, behavior: d.behavior, width: d.width, height: d.height };
      }),
      keeper: {
        speed: raw.keeper.speed,
        reach: raw.keeper.reach,
        reaction: raw.keeper.reaction,
        fakeout: raw.keeper.fakeout
      },
      targets: raw.targets.map(function (t) {
        return {
          x: t.x,
          y: t.y,
          r: t.r,
          mult: t.mult,
          moveAmpX: t.moveAmpX,
          moveAmpY: t.moveAmpY,
          speed: t.speed
        };
      })
    };
  });

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function makeRng(seed) {
    var s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Exact discrete sub-step distance factor for v_{n+1} = v_n * d, x_{n+1} = x_n + v_{n+1} * h
  function discretePosSum(steps, h, d) {
    return h * d * (1 - Math.pow(d, steps)) / (1 - d);
  }

  function discreteGravityDrop(steps, h, d, g) {
    var vy = 0;
    var y = 0;
    for (var i = 0; i < steps; i++) {
      vy = (vy - g * h) * d;
      y += vy * h;
    }
    return -y;
  }

  function stepFreeFlightSub(state, h, wind) {
    var d = 1 - DRAG * h;
    var horiz = Math.hypot(state.vx, state.vz);
    var ax = wind * WIND_ACCEL;
    var az = 0;
    if (horiz > 0.001) {
      var sf = horiz * MAGNUS_K;
      ax += state.spin * sf * (-state.vz / horiz);
      az += state.spin * sf * (state.vx / horiz);
    }
    var ay = -GRAVITY - state.topSpin * 1.6;
    state.vx = (state.vx + ax * h) * d;
    state.vy = (state.vy + ay * h) * d;
    state.vz = (state.vz + az * h) * d;
    state.x += state.vx * h;
    state.y += state.vy * h;
    state.z += state.vz * h;
  }

  function computeBaseLaunch(spot, aim) {
    var power = clamp(Number(aim.power) || 0.65, 0.2, 1.0);
    var yaw = clamp(Number(aim.yaw) || 0, -4.6, 4.6);
    var loft = clamp(Number(aim.loft) || 1.2, 0.2, 3.2);
    var spin = clamp(Number(aim.spin) || 0, -1, 1);
    var topSpin = power > 0.72 ? (power - 0.72) * 0.85 : 0;

    var forwardSpeed = lerp(16.2, 32.8, (power - 0.2) / 0.8);
    var approxT = spot.z / forwardSpeed;
    var steps = Math.max(24, Math.round(approxT / FIXED_DT));
    var d = 1 - DRAG * FIXED_DT;
    var s1 = discretePosSum(steps, FIXED_DT, d);
    var gEff = GRAVITY + topSpin * 1.6;
    var drop = discreteGravityDrop(steps, FIXED_DT, d, gEff);

    var vx = (yaw - spot.x) / s1;
    var vz = -spot.z / s1;
    var vy = (loft - GOAL.ballR + drop) / s1;
    return {
      vx: vx,
      vy: vy,
      vz: vz,
      spin: spin,
      topSpin: topSpin,
      speed: Math.hypot(vx, vy, vz),
      steps: steps
    };
  }

  function traceCrossingAtGoal(spot, launch, wind) {
    var st = {
      x: spot.x,
      y: GOAL.ballR,
      z: spot.z,
      vx: launch.vx,
      vy: launch.vy,
      vz: launch.vz,
      spin: launch.spin,
      topSpin: launch.topSpin,
      t: 0
    };
    var pts = [{ x: st.x, y: st.y, z: st.z, t: 0 }];
    var maxSteps = 300;
    for (var i = 0; i < maxSteps && st.z > 0; i++) {
      var prevX = st.x;
      var prevY = st.y;
      var prevZ = st.z;
      var prevT = st.t;
      stepFreeFlightSub(st, FIXED_DT, wind);
      if (st.y < GOAL.ballR) {
        st.y = GOAL.ballR;
        if (st.vy < -0.8) {
          st.vy = -st.vy * 0.58;
          st.vx *= 0.88;
          st.vz *= 0.88;
        } else {
          st.vy = 0;
        }
      }
      st.t += FIXED_DT;
      if (st.z <= 0 && prevZ > st.z) {
        var frac = prevZ / (prevZ - st.z);
        pts.push({
          x: lerp(prevX, st.x, frac),
          y: Math.max(GOAL.ballR, lerp(prevY, st.y, frac)),
          z: 0,
          t: lerp(prevT, st.t, frac)
        });
        break;
      }
      pts.push({ x: st.x, y: st.y, z: st.z, t: st.t });
      if (st.vz >= -0.2) break;
    }
    return pts;
  }

  function computeCupStars(score, thresholds) {
    if (!thresholds || thresholds.length < 3) return 0;
    if (score >= thresholds[2]) return 3;
    if (score >= thresholds[1]) return 2;
    if (score >= thresholds[0]) return 1;
    return 0;
  }

  function create(opts) {
    opts = opts || {};
    var baseSeed = typeof opts.seed === 'number' ? (opts.seed >>> 0) : 0x2026f00d;
    var rng = makeRng(baseSeed);

    var events = [];
    var sim = {
      mode: 'cup',
      phase: 'aim',
      time: 0,
      theme: 'school',
      worldIndex: 0,
      worldName: WORLDS[0].name,
      roundId: 'w1-1',
      levelIndex: 0,
      levelTitle: LEVELS[0].title,
      starThresholds: LEVELS[0].starThresholds.slice(),
      dda: { assist: 0, keeperScale: 1, windScale: 1 },
      score: 0,
      coinsCollected: 0,
      streak: 0,
      bestStreak: 0,
      fireBall: false,
      lives: 0,
      maxLives: 0,
      kickIndex: 0,
      totalKicks: 5,
      kickHistory: [],
      shots: 0,
      goals: 0,
      duo: {
        active: false,
        shooter: 0,
        keeper: 1,
        p1Goals: 0,
        p2Goals: 0,
        p1Kicks: 0,
        p2Kicks: 0,
        suddenDeath: false,
        winner: -1,
        history: [[], []]
      },
      wind: 0,
      aim: { yaw: 0, loft: 1.35, spin: 0, power: 0.65, charging: false },
      spot: { x: 0, y: 0, z: 17.5 },
      ball: {
        x: 0, y: GOAL.ballR, z: 17.5,
        vx: 0, vy: 0, vz: 0,
        r: GOAL.ballR,
        spin: 0, baseSpin: 0, aftertouch: 0, launchSpin: 0, topSpin: 0,
        rotX: 0, rotY: 0, rotZ: 0,
        squash: 0, speed: 0, speedKmh: 0, sweetSpot: false,
        inGoal: false, scored: false, saved: false, missed: false,
        kissedPost: false, passedOutside: false, blockedByWall: false,
        flightTime: 0, postCd: 0
      },
      keeper: {
        x: 0, y: 0, z: 0.35,
        vx: 0, vy: 0,
        state: 'idle',
        diveProgress: 0,
        diveHigh: false,
        diveStartX: 0,
        diveTargetX: 0,
        reach: 0.85,
        speed: 2.4,
        reaction: 0.32,
        fakeout: 0,
        dirX: 0,
        hopPhase: 0,
        aiTargetX: 0,
        aiTargetY: 1.0,
        aiCommitted: false
      },
      wall: [],
      targets: [],
      coins: [],
      netHit: { active: false, x: 0, y: 1.2, strength: 0, age: 0 },
      celebrateTimer: 0,
      currentSetup: null
    };

    function emit(ev) {
      events.push(ev);
    }

    function normalizeDda(ddaOpts) {
      if (!ddaOpts || typeof ddaOpts !== 'object') {
        return { assist: 0, keeperScale: 1, windScale: 1 };
      }
      return {
        assist: clamp(typeof ddaOpts.assist === 'number' ? ddaOpts.assist : 0, 0, 1),
        keeperScale: clamp(typeof ddaOpts.keeperScale === 'number' ? ddaOpts.keeperScale : 1, 0.6, 1.25),
        windScale: clamp(typeof ddaOpts.windScale === 'number' ? ddaOpts.windScale : 1, 0.5, 1.2)
      };
    }

    function applySetupForKick(setup) {
      sim.currentSetup = setup;
      sim.spot.x = setup.spot.x;
      sim.spot.y = 0;
      sim.spot.z = setup.spot.z;
      sim.wind = Number((setup.wind * sim.dda.windScale).toFixed(3));

      // Place ball on spot
      var b = sim.ball;
      b.x = sim.spot.x;
      b.y = GOAL.ballR;
      b.z = sim.spot.z;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      b.spin = 0;
      b.baseSpin = 0;
      b.aftertouch = 0;
      b.launchSpin = 0;
      b.topSpin = 0;
      b.squash = 0;
      b.speed = 0;
      b.speedKmh = 0;
      b.sweetSpot = false;
      b.inGoal = false;
      b.scored = false;
      b.saved = false;
      b.missed = false;
      b.kissedPost = false;
      b.passedOutside = false;
      b.blockedByWall = false;
      b.flightTime = 0;
      b.postCd = 0;

      // Reset default aim gently toward center so each kick starts clean
      sim.aim.charging = false;

      // Reset keeper
      var k = sim.keeper;
      k.x = sim.mode === 'duo' ? 0 : clamp(sim.spot.x * 0.12, -0.9, 0.9);
      k.y = 0;
      k.z = 0.35;
      k.vx = 0;
      k.vy = 0;
      k.state = 'idle';
      k.diveProgress = 0;
      k.diveHigh = false;
      k.diveStartX = k.x;
      k.diveTargetX = k.x;
      k.speed = setup.keeper.speed * sim.dda.keeperScale;
      k.reach = setup.keeper.reach * lerp(0.92, 1.05, clamp((sim.dda.keeperScale - 0.6) / 0.65, 0, 1));
      k.reaction = setup.keeper.reaction / Math.max(0.7, sim.dda.keeperScale);
      k.fakeout = setup.keeper.fakeout;
      k.dirX = 0;
      k.hopPhase = 0;
      k.aiTargetX = k.x;
      k.aiTargetY = 1.0;
      k.aiCommitted = false;

      // Build defender wall between spot and goal
      var wallZ = clamp(sim.spot.z * 0.56, 10.2, 13.0);
      var lineCenterX = sim.spot.x * (wallZ / sim.spot.z);
      sim.wall = (setup.wall || []).map(function (w, idx) {
        var wx = lineCenterX + w.offsetX;
        return {
          index: idx,
          x: wx,
          y: 0,
          z: wallZ,
          baseX: wx,
          offsetX: w.offsetX,
          width: w.width || 0.64,
          height: w.height || 1.68,
          behavior: w.behavior || 'still',
          shield: w.behavior === 'shield',
          stunned: false,
          smashed: false,
          jumped: false,
          vx: 0,
          vy: 0
        };
      });

      // Build target rings right in front of goal plane so aiming at (t.x, t.y) hits bullseye cleanly
      sim.targets = (setup.targets || []).map(function (t, idx) {
        return {
          index: idx,
          x: t.x,
          y: t.y,
          z: 0.08,
          baseX: t.x,
          baseY: t.y,
          r: t.r || 0.6,
          mult: t.mult || 2,
          moveAmpX: t.moveAmpX || 0,
          moveAmpY: t.moveAmpY || 0,
          speed: t.speed || 0,
          hit: false,
          pulse: 0.5
        };
      });

      // Spawn 1-2 floating 3D corridor coins on Cup & Endless kicks ([] in duo)
      sim.coins = [];
      if (sim.mode !== 'duo') {
        var coinZ = clamp(sim.spot.z * 0.46, 8.0, 11.0);
        var wallMinX = Infinity;
        var wallMaxX = -Infinity;
        for (var wi = 0; wi < sim.wall.length; wi++) {
          var wd = sim.wall[wi];
          var slidePad = wd.behavior === 'slide' ? 0.72 : 0;
          var halfSpan = wd.width * 0.5 + slidePad + 0.45;
          if (wd.baseX - halfSpan < wallMinX) wallMinX = wd.baseX - halfSpan;
          if (wd.baseX + halfSpan > wallMaxX) wallMaxX = wd.baseX + halfSpan;
        }

        var seedNum = Math.max(0, sim.levelIndex) * 7 + sim.kickIndex * 3;
        var rightClear = wallMaxX === -Infinity || wallMaxX + 0.45 <= 2.9;
        var leftClear = wallMinX === Infinity || wallMinX - 0.45 >= -2.9;
        var baseRightX = clamp(
          Math.max(1.85 + ((seedNum % 3) * 0.22), wallMaxX === -Infinity ? 1.85 : wallMaxX + 0.55),
          1.6,
          2.9
        );
        var baseLeftX = clamp(
          Math.min(-1.85 - (((seedNum + 1) % 3) * 0.22), wallMinX === Infinity ? -1.85 : wallMinX - 0.55),
          -2.9,
          -1.6
        );
        var baseY1 = Number(clamp(1.42 + ((seedNum % 4) * 0.14), 1.25, 1.95).toFixed(2));
        var baseY2 = Number(clamp(1.5 + (((seedNum + 2) % 4) * 0.13), 1.25, 1.95).toFixed(2));

        var primarySide = sim.spot.x > 0.4 ? -1 : sim.spot.x < -0.4 ? 1 : (sim.kickIndex % 2 === 0 ? 1 : -1);
        var spawnTwo = rightClear && leftClear && (sim.wall.length <= 2 || sim.kickIndex % 2 === 0);
        if (spawnTwo) {
          var sidesOrder = primarySide > 0 ? [1, -1] : [-1, 1];
          for (var si = 0; si < 2; si++) {
            var sd = sidesOrder[si];
            sim.coins.push({
              index: si,
              x: Number((sd > 0 ? baseRightX : baseLeftX).toFixed(2)),
              y: si === 0 ? baseY1 : baseY2,
              z: coinZ,
              r: 0.44,
              collected: false,
              phase: si * 1.7
            });
          }
        } else {
          var chosenSide = primarySide;
          if (chosenSide > 0 && !rightClear) chosenSide = -1;
          else if (chosenSide < 0 && !leftClear) chosenSide = 1;
          sim.coins.push({
            index: 0,
            x: Number((chosenSide > 0 ? baseRightX : baseLeftX).toFixed(2)),
            y: baseY1,
            z: coinZ,
            r: 0.44,
            collected: false,
            phase: 0
          });
        }
      }

      sim.netHit.active = false;
      sim.netHit.strength = 0;
      sim.netHit.age = 0;
      sim.phase = 'aim';
      sim.celebrateTimer = 0;
    }

    function makeEndlessSetup(index) {
      var tier = Math.min(4, Math.floor(index / 3));
      var world = WORLDS[tier];
      sim.worldIndex = tier;
      sim.worldName = world.name;
      sim.theme = world.theme;

      var spread = Math.min(3.8, 0.8 + index * 0.35);
      var spotX = index === 0 ? 0 : Number(((rng() * 2 - 1) * spread).toFixed(2));
      var spotZ = Number(clamp(18.0 + index * 0.48, 18.0, 25.0).toFixed(2));
      var maxWind = index < 2 ? 0 : Math.min(3.4, 0.7 + index * 0.22);
      var wind = maxWind === 0 ? 0 : Number(((rng() * 2 - 1) * maxWind).toFixed(2));

      var wallCount = index === 0 ? 0 : Math.min(4, 1 + Math.floor(index / 3));
      var behaviors = ['still', 'jump', 'slide', 'shield'];
      var wall = [];
      var span = (wallCount - 1) * 0.34;
      for (var i = 0; i < wallCount; i++) {
        var beh = index < 3 ? 'still' : behaviors[(index + i) % Math.min(behaviors.length, 2 + tier)];
        wall.push(mkWall(Number((-span + i * 0.68).toFixed(2)), beh, beh === 'shield' ? 0.7 : 0.64, 1.66));
      }

      var targetR = clamp(0.68 - index * 0.012, 0.5, 0.68);
      var mult = index >= 4 ? 3 : 2;
      var move = index >= 3 ? Math.min(0.32, 0.14 + index * 0.015) : 0;
      var targets = [
        mkTarget(-2.55, 1.72, targetR, mult, 0, move, 2.0 + tier * 0.2),
        mkTarget(2.55, 1.72, targetR, mult, 0, move, 2.0 + tier * 0.2)
      ];

      return {
        spot: { x: spotX, z: spotZ },
        wind: wind,
        wall: wall,
        keeper: {
          speed: clamp(2.35 + index * 0.18, 2.35, 4.75),
          reach: clamp(0.86 + index * 0.025, 0.86, 1.2),
          reaction: clamp(0.33 - index * 0.014, 0.13, 0.33),
          fakeout: clamp(index * 0.03, 0, 0.4)
        },
        targets: targets
      };
    }

    function makeDuoSetup(pairIndex) {
      var worldIdx = pairIndex % WORLDS.length;
      var w = WORLDS[worldIdx];
      sim.worldIndex = worldIdx;
      sim.worldName = w.name;
      sim.theme = w.theme;

      var spots = [
        { x: 0, z: 18.5, wind: 0, wall: [] },
        { x: -2.1, z: 19.5, wind: 0.9, wall: [mkWall(0, 'still', 0.64, 1.64)] },
        { x: 2.1, z: 20.0, wind: -1.1, wall: [mkWall(-0.34, 'still', 0.64, 1.66), mkWall(0.34, 'still', 0.64, 1.66)] },
        { x: -2.8, z: 21.0, wind: 1.6, wall: [mkWall(-0.34, 'jump', 0.64, 1.68), mkWall(0.34, 'jump', 0.64, 1.68)] },
        { x: 0, z: 22.0, wind: -1.9, wall: [mkWall(-0.68, 'slide', 0.64, 1.68), mkWall(0.68, 'slide', 0.64, 1.68)] }
      ];
      var preset = spots[pairIndex % spots.length];
      return {
        spot: { x: preset.x, z: preset.z },
        wind: preset.wind,
        wall: preset.wall,
        keeper: { speed: 5.0, reach: 1.06, reaction: 0, fakeout: 0 },
        targets: [
          mkTarget(-2.55, 1.75, 0.62, 2, 0, 0, 0),
          mkTarget(2.55, 1.75, 0.62, 2, 0, 0, 0)
        ]
      };
    }

    function resetCommonRoundState(mode, ddaOpts) {
      events.length = 0;
      sim.mode = mode;
      sim.dda = mode === 'duo' ? { assist: 0, keeperScale: 1, windScale: 1 } : normalizeDda(ddaOpts);
      sim.time = 0;
      sim.score = 0;
      sim.coinsCollected = 0;
      sim.streak = 0;
      sim.bestStreak = 0;
      sim.fireBall = false;
      sim.kickIndex = 0;
      sim.kickHistory = [];
      sim.shots = 0;
      sim.goals = 0;
      sim.aim = { yaw: 0, loft: 1.35, spin: 0, power: 0.65, charging: false };
      sim.duo = {
        active: mode === 'duo',
        shooter: 0,
        keeper: 1,
        p1Goals: 0,
        p2Goals: 0,
        p1Kicks: 0,
        p2Kicks: 0,
        suddenDeath: false,
        winner: -1,
        history: [[], []]
      };
    }

    function startCup(levelIndex, ddaOpts) {
      var idx = clamp(Math.floor(Number(levelIndex) || 0), 0, LEVELS.length - 1);
      var lvl = LEVELS[idx];
      rng = makeRng((baseSeed ^ ((idx + 1) * 0x45d9f3b)) >>> 0);
      resetCommonRoundState('cup', ddaOpts);
      sim.levelIndex = idx;
      sim.levelTitle = lvl.title;
      sim.worldIndex = lvl.world;
      sim.worldName = lvl.worldName;
      sim.theme = lvl.theme;
      sim.roundId = lvl.id;
      sim.starThresholds = lvl.starThresholds.slice();
      sim.lives = 0;
      sim.maxLives = 0;
      sim.totalKicks = lvl.kicks;
      applySetupForKick(lvl);
      return getState();
    }

    function startEndless(ddaOpts) {
      rng = makeRng((baseSeed ^ 0x77aa5511) >>> 0);
      resetCommonRoundState('endless', ddaOpts);
      sim.levelIndex = -1;
      sim.levelTitle = 'تحدّي السلسلة';
      sim.roundId = 'endless';
      sim.starThresholds = [0, 0, 0];
      sim.lives = 3;
      sim.maxLives = 3;
      sim.totalKicks = 0;
      applySetupForKick(makeEndlessSetup(0));
      return getState();
    }

    function startDuo() {
      rng = makeRng((baseSeed ^ 0x22dd8844) >>> 0);
      resetCommonRoundState('duo', null);
      sim.levelIndex = -1;
      sim.levelTitle = 'مواجهة لاعبين';
      sim.roundId = 'duo';
      sim.starThresholds = [0, 0, 0];
      sim.lives = 0;
      sim.maxLives = 0;
      sim.totalKicks = 10;
      sim.duo.shooter = 0;
      sim.duo.keeper = 1;
      applySetupForKick(makeDuoSetup(0));
      return getState();
    }

    function setAim(patch) {
      if (!patch || typeof patch !== 'object') return sim.aim;
      if (typeof patch.yaw === 'number' && !Number.isNaN(patch.yaw)) {
        sim.aim.yaw = clamp(patch.yaw, -4.6, 4.6);
      }
      if (typeof patch.loft === 'number' && !Number.isNaN(patch.loft)) {
        sim.aim.loft = clamp(patch.loft, 0.2, 3.2);
      }
      if (typeof patch.spin === 'number' && !Number.isNaN(patch.spin)) {
        sim.aim.spin = clamp(patch.spin, -1, 1);
      }
      if (typeof patch.power === 'number' && !Number.isNaN(patch.power)) {
        sim.aim.power = clamp(patch.power, 0.2, 1.0);
      }
      if (typeof patch.charging === 'boolean') {
        sim.aim.charging = patch.charging;
      }
      return sim.aim;
    }

    function previewArc(steps) {
      var count = Math.max(2, Math.floor(Number(steps) || 24));
      var launch = computeBaseLaunch(sim.spot, sim.aim);
      var raw = traceCrossingAtGoal(sim.spot, launch, sim.wind);
      if (raw.length <= 1) {
        return [{ x: sim.spot.x, y: GOAL.ballR, z: sim.spot.z, t: 0 }];
      }
      var totalT = raw[raw.length - 1].t;
      var out = [];
      var cursor = 0;
      for (var i = 0; i < count; i++) {
        if (i === 0) {
          out.push({ x: raw[0].x, y: raw[0].y, z: raw[0].z, t: 0 });
          continue;
        }
        if (i === count - 1) {
          var last = raw[raw.length - 1];
          out.push({ x: last.x, y: last.y, z: last.z, t: last.t });
          continue;
        }
        var targetT = (totalT * i) / (count - 1);
        while (cursor < raw.length - 2 && raw[cursor + 1].t < targetT) {
          cursor++;
        }
        var a = raw[cursor];
        var b = raw[cursor + 1];
        var span = b.t - a.t;
        var f = span > 1e-6 ? clamp((targetT - a.t) / span, 0, 1) : 0;
        out.push({
          x: lerp(a.x, b.x, f),
          y: lerp(a.y, b.y, f),
          z: lerp(a.z, b.z, f),
          t: targetT
        });
      }
      return out;
    }

    function aimForTarget(targetX, targetY, spin, power) {
      var tx = (typeof targetX === 'number' && !Number.isNaN(targetX)) ? targetX : sim.aim.yaw;
      var ty = (typeof targetY === 'number' && !Number.isNaN(targetY)) ? targetY : sim.aim.loft;
      var sp = clamp((typeof spin === 'number' && !Number.isNaN(spin)) ? spin : sim.aim.spin, -1, 1);
      var pw = clamp((typeof power === 'number' && !Number.isNaN(power)) ? power : sim.aim.power, 0.2, 1.0);
      var yaw = clamp(tx, -4.6, 4.6);
      var loft = clamp(ty, 0.25, 3.15);

      for (var iter = 0; iter < 3; iter++) {
        var launch = computeBaseLaunch(sim.spot, {
          yaw: yaw,
          loft: loft,
          spin: sp,
          power: pw
        });
        var path = traceCrossingAtGoal(sim.spot, launch, 0);
        var end = path[path.length - 1];
        var errX = tx - end.x;
        var errY = ty - end.y;
        if (Math.abs(errX) < 0.004 && Math.abs(errY) < 0.004) break;
        yaw = clamp(yaw + errX, -4.6, 4.6);
        loft = clamp(loft + errY, 0.25, 3.15);
      }

      return { yaw: yaw, loft: loft };
    }

    function setKeeperInput(dirX, diveZone) {
      if (sim.mode !== 'duo') return;
      var k = sim.keeper;
      if (typeof dirX === 'number' && !Number.isNaN(dirX)) {
        k.dirX = clamp(dirX, -1, 1);
      }
      if (diveZone && typeof diveZone === 'object') {
        if (k.state === 'idle') {
          var side = diveZone.side < 0 ? -1 : diveZone.side > 0 ? 1 : 0;
          k.state = side < 0 ? 'diveL' : side > 0 ? 'diveR' : 'jump';
          k.diveHigh = Boolean(diveZone.high);
          k.diveProgress = 0;
          k.diveStartX = k.x;
          k.diveTargetX = clamp(k.x + side * 2.1, -GOAL.halfW + 0.35, GOAL.halfW - 0.35);
        }
      }
    }

    function applyDdaMagnetism(aimIn) {
      var assist = sim.dda.assist;
      if (sim.mode === 'duo' || assist <= 0) return aimIn;

      var adjusted = {
        yaw: aimIn.yaw,
        loft: aimIn.loft,
        spin: aimIn.spin,
        power: aimIn.power
      };
      var baseLaunch = computeBaseLaunch(sim.spot, adjusted);
      var path = traceCrossingAtGoal(sim.spot, baseLaunch, sim.wind);
      var end = path[path.length - 1];

      // Gentle frame rescue when nearly inside goalposts/crossbar
      var safeX = GOAL.halfW - GOAL.ballR * 1.3;
      var safeY = GOAL.height - GOAL.ballR * 1.3;
      if (Math.abs(end.x) > safeX && Math.abs(end.x) < GOAL.halfW + 0.75 * assist) {
        var targetEndX = (end.x > 0 ? 1 : -1) * (safeX - 0.15);
        adjusted.yaw = clamp(adjusted.yaw + (targetEndX - end.x) * (0.75 * assist), -4.6, 4.6);
      }
      if (end.y > safeY && end.y < GOAL.height + 0.65 * assist) {
        var targetEndY = safeY - 0.15;
        adjusted.loft = clamp(adjusted.loft + (targetEndY - end.y) * (0.75 * assist), 0.2, 3.2);
      }

      // Gentle pull toward nearby bonus target ring
      for (var i = 0; i < sim.targets.length; i++) {
        var t = sim.targets[i];
        if (t.hit) continue;
        var dx = t.x - end.x;
        var dy = t.y - end.y;
        var dist = Math.hypot(dx, dy);
        var pullRadius = t.r * (1.1 + 0.75 * assist);
        if (dist > 0.01 && dist < pullRadius) {
          var pull = 0.28 * assist;
          adjusted.yaw = clamp(adjusted.yaw + dx * pull, -4.6, 4.6);
          adjusted.loft = clamp(adjusted.loft + dy * pull, 0.2, 3.2);
          break;
        }
      }
      return adjusted;
    }

    function shoot(shotParams) {
      if (sim.phase !== 'aim') {
        return { ok: false, speed: 0, speedKmh: 0, sweetSpot: false, fireBall: sim.fireBall };
      }
      if (shotParams && typeof shotParams === 'object') {
        setAim(shotParams);
      }
      var explicitSweet = shotParams && typeof shotParams === 'object' ? shotParams.sweetSpot : undefined;
      var sweetSpot = explicitSweet !== false &&
        sim.aim.power >= 0.72 && sim.aim.power <= 0.90 &&
        (explicitSweet === true || Boolean(sim.aim.charging));
      sim.aim.charging = false;

      var launchAim = applyDdaMagnetism(sim.aim);
      var launch = computeBaseLaunch(sim.spot, launchAim);
      if (sweetSpot) {
        launch.vx *= 1.04;
        launch.vy *= 1.04;
        launch.vz *= 1.04;
        launch.topSpin += 0.18;
        launch.speed = Math.hypot(launch.vx, launch.vy, launch.vz);
      }
      var b = sim.ball;
      b.x = sim.spot.x;
      b.y = GOAL.ballR;
      b.z = sim.spot.z;
      b.vx = launch.vx;
      b.vy = launch.vy;
      b.vz = launch.vz;
      b.spin = launch.spin;
      b.baseSpin = launch.spin;
      b.aftertouch = 0;
      b.launchSpin = launch.spin;
      b.topSpin = launch.topSpin;
      b.speed = launch.speed;
      b.sweetSpot = sweetSpot;
      b.speedKmh = Math.round(b.speed * 3.9);
      b.squash = 0.75;
      b.inGoal = false;
      b.scored = false;
      b.saved = false;
      b.missed = false;
      b.kissedPost = false;
      b.passedOutside = false;
      b.blockedByWall = false;
      b.flightTime = 0;
      b.postCd = 0;

      // Trigger jump wall defenders
      for (var i = 0; i < sim.wall.length; i++) {
        var w = sim.wall[i];
        if (w.behavior === 'jump' && !w.smashed) {
          w.jumped = false;
        }
      }

      // Compute goalkeeper AI read (curve spin partially fools initial read)
      if (sim.mode !== 'duo') {
        var path = traceCrossingAtGoal(sim.spot, launch, sim.wind);
        var end = path[path.length - 1];
        var spinDeception = launch.spin * 0.95;
        var fakeJitter = sim.keeper.fakeout * (rng() - 0.5) * 0.4;
        sim.keeper.aiTargetX = clamp(end.x - spinDeception + fakeJitter, -GOAL.halfW + 0.45, GOAL.halfW - 0.45);
        sim.keeper.aiTargetY = clamp(end.y, 0.35, GOAL.height - 0.15);
        sim.keeper.aiCommitted = false;
      }

      sim.shots++;
      sim.phase = 'flight';

      emit({
        type: 'kick',
        x: b.x,
        y: b.y,
        z: b.z,
        power: sim.aim.power,
        spin: b.spin,
        fireBall: sim.fireBall,
        sweetSpot: b.sweetSpot,
        speed: b.speed,
        speedKmh: b.speedKmh,
        shooter: sim.duo.shooter
      });

      return { ok: true, speed: b.speed, speedKmh: b.speedKmh, sweetSpot: b.sweetSpot, fireBall: sim.fireBall };
    }

    function nudgeFlightSpin(deltaSpin, dt) {
      if (sim.phase !== 'flight') return sim.ball.spin;
      var b = sim.ball;
      if (b.flightTime > 0.35 || b.scored || b.saved || b.blockedByWall) return b.spin;
      var dSpin = Number(deltaSpin) || 0;
      if (dSpin === 0) return b.spin;
      var inc = typeof dt === 'number' ? dSpin * Math.max(dt * 1.6, 0.02) : dSpin;
      if (typeof dt === 'number' && Math.abs(dSpin) <= 0.3 && dt >= 0.05) {
        inc = dSpin;
      }
      b.aftertouch = clamp(b.aftertouch + inc, -0.25, 0.25);
      b.spin = clamp(b.baseSpin + b.aftertouch, -1.25, 1.25);
      if (Math.abs(b.spin) > Math.abs(b.launchSpin)) {
        b.launchSpin = b.spin;
      }
      return b.spin;
    }

    function updateTargetsAndWall(dt, inFlight) {
      for (var i = 0; i < sim.targets.length; i++) {
        var t = sim.targets[i];
        if (t.speed > 0) {
          t.x = t.baseX + Math.sin(sim.time * t.speed + i * 1.3) * t.moveAmpX;
          t.y = clamp(t.baseY + Math.cos(sim.time * t.speed + i * 0.9) * t.moveAmpY, 0.45, GOAL.height - 0.32);
        }
        t.pulse = sim.time * 4.2 + i * 1.1;
      }

      for (var ci = 0; ci < sim.coins.length; ci++) {
        sim.coins[ci].phase += dt * 3.2;
      }

      for (var j = 0; j < sim.wall.length; j++) {
        var w = sim.wall[j];
        if (w.smashed) {
          w.x += w.vx * dt;
          w.y += w.vy * dt;
          w.vy -= GRAVITY * dt;
          if (w.y < 0) {
            w.y = 0;
            w.vy = 0;
            w.vx *= 0.85;
          }
          continue;
        }
        if (w.behavior === 'slide') {
          w.x = w.baseX + Math.sin(sim.time * 2.15 + j * 0.9) * 0.72;
        }
        if (w.behavior === 'jump') {
          if (inFlight) {
            if (!w.jumped && sim.ball.flightTime >= 0.06) {
              w.jumped = true;
              w.vy = 3.2;
            }
            if (w.jumped) {
              w.y += w.vy * dt;
              w.vy -= GRAVITY * dt;
              if (w.y < 0) {
                w.y = 0;
                w.vy = 0;
              }
            }
          } else {
            w.y = Math.abs(Math.sin(sim.time * 3.4 + j * 0.6)) * 0.09;
          }
        }
      }
    }

    function updateKeeper(dt) {
      var k = sim.keeper;
      k.hopPhase += dt * 5.2;

      if (sim.phase === 'celebrate' || sim.phase === 'over') {
        if (k.state === 'diveL' || k.state === 'diveR' || k.state === 'jump') {
          k.diveProgress = Math.min(1, k.diveProgress + dt * 2.6);
        }
        k.y = Math.max(0, k.y - GRAVITY * 0.5 * dt);
        return;
      }

      if (sim.mode === 'duo') {
        if (k.state === 'idle') {
          k.vx = k.dirX * k.speed;
          k.x = clamp(k.x + k.vx * dt, -GOAL.halfW + 0.4, GOAL.halfW - 0.4);
          k.y = Math.abs(Math.sin(k.hopPhase)) * 0.07;
        } else if (k.state === 'diveL' || k.state === 'diveR') {
          k.diveProgress = Math.min(1, k.diveProgress + dt * 2.5);
          var ease = 1 - Math.pow(1 - k.diveProgress, 2);
          k.x = lerp(k.diveStartX, k.diveTargetX, ease);
          var arc = Math.sin(k.diveProgress * Math.PI);
          k.y = (k.diveHigh ? 0.85 : 0.25) * arc;
          if (k.diveProgress >= 1 && sim.phase === 'aim') {
            k.state = 'idle';
            k.y = 0;
          }
        } else if (k.state === 'jump') {
          k.diveProgress = Math.min(1, k.diveProgress + dt * 2.4);
          k.y = 0.82 * Math.sin(k.diveProgress * Math.PI);
          if (k.diveProgress >= 1 && sim.phase === 'aim') {
            k.state = 'idle';
            k.y = 0;
          }
        }
        return;
      }

      // 1P Goalkeeper AI
      if (sim.phase === 'aim') {
        var idleHome = clamp(sim.spot.x * 0.12, -0.9, 0.9) + Math.sin(sim.time * 2.1) * (0.25 + k.fakeout * 0.6);
        k.x = lerp(k.x, idleHome, Math.min(1, dt * 4));
        k.y = Math.abs(Math.sin(k.hopPhase)) * 0.08;
        k.state = 'idle';
        k.diveProgress = 0;
        return;
      }

      if (sim.phase === 'flight') {
        var b = sim.ball;
        if (b.flightTime < k.reaction) {
          // Small anticipation hop before committing
          k.y = Math.abs(Math.sin(k.hopPhase * 1.4)) * 0.1;
          return;
        }

        // Update read slightly while ball is still in mid-flight, preserving curve advantage
        if (b.z > 7.5 && b.vz < -1) {
          var tRem = (b.z - k.z) / (-b.vz);
          var roughX = b.x + b.vx * tRem * 0.68;
          k.aiTargetX = lerp(k.aiTargetX, clamp(roughX, -GOAL.halfW + 0.45, GOAL.halfW - 0.45), Math.min(1, dt * 1.9));
          k.aiTargetY = clamp(b.y + b.vy * tRem * 0.5, 0.3, GOAL.height - 0.15);
        }

        var dx = k.aiTargetX - k.x;
        if (!k.aiCommitted && b.z < 7.0 && (Math.abs(dx) > 0.65 || k.aiTargetY > 1.62)) {
          k.aiCommitted = true;
          if (Math.abs(dx) <= 0.55 && k.aiTargetY > 1.55) {
            k.state = 'jump';
            k.diveHigh = true;
            k.diveProgress = 0;
            k.diveStartX = k.x;
            k.diveTargetX = clamp(k.x + dx, -GOAL.halfW + 0.45, GOAL.halfW - 0.45);
          } else {
            k.state = dx < 0 ? 'diveL' : 'diveR';
            k.diveHigh = k.aiTargetY > 1.38;
            k.diveProgress = 0;
            k.diveStartX = k.x;
            var maxDiveDist = 0.85 + (k.speed - 2.15) * 0.22;
            k.diveTargetX = clamp(k.x + clamp(dx, -maxDiveDist, maxDiveDist), -GOAL.halfW + 0.65, GOAL.halfW - 0.65);
          }
        }

        if (k.state === 'diveL' || k.state === 'diveR') {
          var prevKX = k.x;
          var diveRate = clamp(1.7 + (k.speed - 2.15) * 0.22, 1.7, 2.35);
          k.diveProgress = Math.min(1, k.diveProgress + dt * diveRate);
          var dEase = 1 - Math.pow(1 - k.diveProgress, 2);
          k.x = lerp(k.diveStartX, k.diveTargetX, dEase);
          k.vx = dt > 0 ? (k.x - prevKX) / dt : 0;
          k.y = (k.diveHigh ? 0.72 : 0.22) * Math.sin(k.diveProgress * Math.PI);
        } else if (k.state === 'jump') {
          k.diveProgress = Math.min(1, k.diveProgress + dt * 2.4);
          k.x = lerp(k.diveStartX, k.diveTargetX, k.diveProgress);
          k.y = 0.76 * Math.sin(k.diveProgress * Math.PI);
        } else {
          var shuffleSpeed = k.speed * 0.28;
          var maxMove = shuffleSpeed * dt;
          k.x = clamp(k.x + clamp(dx, -maxMove, maxMove), -GOAL.halfW + 0.65, GOAL.halfW - 0.65);
          k.y = Math.abs(Math.sin(k.hopPhase)) * 0.06;
        }
      }
    }

    function checkCoinCollisions(prevX, prevY, prevZ) {
      if (sim.coins.length === 0) return;
      var b = sim.ball;
      if (b.blockedByWall || b.saved) return;
      var dx = b.x - prevX;
      var dy = b.y - prevY;
      var dz = b.z - prevZ;
      var lenSq = dx * dx + dy * dy + dz * dz;
      for (var i = 0; i < sim.coins.length; i++) {
        var c = sim.coins[i];
        if (c.collected) continue;
        var t = 0;
        if (lenSq > 1e-8) {
          t = clamp(((c.x - prevX) * dx + (c.y - prevY) * dy + (c.z - prevZ) * dz) / lenSq, 0, 1);
        }
        var cx = prevX + dx * t;
        var cy = prevY + dy * t;
        var cz = prevZ + dz * t;
        var dist = Math.hypot(cx - c.x, cy - c.y, cz - c.z);
        var hitR = c.r + GOAL.ballR * 0.75;
        if (dist <= hitR) {
          c.collected = true;
          sim.score += 35;
          sim.coinsCollected += 5;
          emit({
            type: 'coin',
            index: c.index,
            x: c.x,
            y: c.y,
            z: c.z,
            coins: 5,
            points: 35
          });
        }
      }
    }

    function checkTargetHits(prevX, prevY, prevZ) {
      var b = sim.ball;
      for (var i = 0; i < sim.targets.length; i++) {
        var t = sim.targets[i];
        if (t.hit) continue;
        var crossedPlane = (prevZ >= t.z && b.z <= t.z) || Math.abs(b.z - t.z) <= 0.08;
        if (!crossedPlane) continue;
        var ix = b.x;
        var iy = b.y;
        if (prevZ > t.z && b.z < t.z && prevZ > b.z) {
          var frac = (prevZ - t.z) / (prevZ - b.z);
          ix = lerp(prevX, b.x, frac);
          iy = lerp(prevY, b.y, frac);
        }
        var dist = Math.hypot(ix - t.x, iy - t.y);
        var hitR = t.r + GOAL.ballR * 0.55;
        if (dist <= hitR) {
          t.hit = true;
          var bullseye = dist <= t.r * 0.48;
          var pts = 50 * t.mult + (bullseye ? 30 : 0);
          sim.score += pts;
          emit({
            type: 'target',
            index: t.index,
            x: t.x,
            y: t.y,
            z: t.z,
            mult: t.mult,
            points: pts,
            bullseye: bullseye
          });
        }
      }
    }

    function checkWallCollisions(prevZ) {
      var b = sim.ball;
      if (b.blockedByWall) return;
      for (var i = 0; i < sim.wall.length; i++) {
        var w = sim.wall[i];
        if (w.smashed || w.stunned) continue;
        var zCrossed = (prevZ >= w.z && b.z <= w.z) || Math.abs(b.z - w.z) <= GOAL.ballR + 0.16;
        if (!zCrossed) continue;
        var halfW = w.width * 0.5 + (w.shield ? 0.1 : 0) + GOAL.ballR * 0.8;
        var topY = w.y + w.height + (w.shield ? 0.08 : 0) + GOAL.ballR * 0.55;
        var botY = w.y - GOAL.ballR * 0.7;
        if (Math.abs(b.x - w.x) <= halfW && b.y <= topY && b.y >= botY) {
          if (sim.fireBall) {
            w.smashed = true;
            w.stunned = true;
            w.vx = (w.x >= b.x ? 1 : -1) * 6.8 + (w.x === b.x ? 4.5 : 0);
            w.vy = 5.4;
            b.squash = 0.65;
            emit({
              type: 'wallHit',
              index: w.index,
              x: b.x,
              y: b.y,
              z: w.z,
              smashed: true,
              shield: w.shield
            });
          } else {
            w.stunned = true;
            var hadShield = w.shield;
            w.shield = false;
            b.blockedByWall = true;
            b.squash = 0.88;
            b.z = w.z + GOAL.ballR + 0.18;
            b.vz = Math.abs(b.vz) * 0.42 + 2.4;
            b.vx = b.vx * 0.45 + (b.x - w.x) * 6.2;
            b.vy = Math.max(b.vy * 0.35, 3.0);
            b.speed = Math.hypot(b.vx, b.vy, b.vz);
            emit({
              type: 'wallHit',
              index: w.index,
              x: b.x,
              y: b.y,
              z: w.z,
              smashed: false,
              shield: hadShield
            });
            return;
          }
        }
      }
    }

    function checkKeeperCollision(prevZ) {
      var b = sim.ball;
      var k = sim.keeper;
      if (b.scored || b.saved || b.passedOutside || b.vz >= 0) return;
      var crossedPlane = (prevZ >= k.z && b.z <= k.z) || Math.abs(b.z - k.z) <= GOAL.ballR + 0.14;
      if (!crossedPlane) return;

      var diving = k.state === 'diveL' || k.state === 'diveR' || k.state === 'jump';
      var kx = k.x;
      var ky = 0.92 + k.y * 0.5;
      var rx = k.reach * 0.52;
      var ry = 0.86;
      if (k.state === 'diveL' || k.state === 'diveR') {
        rx = sim.mode === 'duo' ? k.reach * 0.85 : k.reach * 0.64;
        ky = (k.diveHigh ? 1.38 : 0.66) + k.y * 0.35;
        ry = k.diveHigh ? 0.66 : 0.58;
      } else if (k.state === 'jump') {
        rx = k.reach * 0.6;
        ky = Math.min(1.42, 1.12 + k.y * 0.45);
        ry = 0.72;
      }

      var padR = sim.mode === 'duo' ? GOAL.ballR * 0.88 : GOAL.ballR * 0.75;
      var nx = (b.x - kx) / (rx + padR);
      var ny = (b.y - ky) / (ry + padR);
      var nd = Math.hypot(nx, ny);
      var saveThreshold = sim.fireBall && sim.mode !== 'duo' ? 0.62 : 1.0;
      if (nd <= saveThreshold) {
        b.saved = true;
        b.squash = 0.85;
        b.z = k.z + GOAL.ballR + 0.06;
        b.vz = Math.abs(b.vz) * 0.46 + 3.1;
        b.vx = (b.x - kx) * 6.5 + (k.state === 'diveR' ? 3.2 : k.state === 'diveL' ? -3.2 : 0);
        b.vy = Math.max(2.4, b.vy * 0.4 + 1.8);
        b.speed = Math.hypot(b.vx, b.vy, b.vz);
        var superSave = diving && nd >= 0.52;
        k.state = 'celebrate';
        emit({
          type: 'save',
          x: b.x,
          y: b.y,
          z: b.z,
          diving: diving,
          superSave: superSave
        });
        enterSettle('save', CELEBRATE_MISS_S);
      }
    }

    function checkGoalFrameCollisions() {
      var b = sim.ball;
      if (b.postCd > 0) return;
      var rSum = GOAL.postR + GOAL.ballR;
      var postOffset = GOAL.halfW + GOAL.postR;
      var barY = GOAL.height + GOAL.postR;

      // Crossbar cylinder along x in [-postOffset, +postOffset] at (y = barY, z = 0)
      if (Math.abs(b.x) <= postOffset + GOAL.ballR * 0.5) {
        var dyBar = b.y - barY;
        var dzBar = b.z;
        var distBar = Math.hypot(dyBar, dzBar);
        if (distBar < rSum && distBar > 1e-5) {
          var ny = dyBar / distBar;
          var nz = dzBar / distBar;
          b.y = barY + ny * (rSum + 0.005);
          b.z = nz * (rSum + 0.005);
          var vn = b.vy * ny + b.vz * nz;
          if (vn < 0) {
            var rest = 0.72;
            b.vy -= (1 + rest) * vn * ny;
            b.vz -= (1 + rest) * vn * nz;
            b.speed = Math.hypot(b.vx, b.vy, b.vz);
            b.squash = 0.9;
            b.kissedPost = true;
            b.postCd = 0.09;
            emit({
              type: 'postHit',
              part: 'crossbar',
              x: b.x,
              y: GOAL.height,
              z: 0,
              speed: b.speed
            });
            return;
          }
        }
      }

      // Left & right vertical post cylinders at (x = ±postOffset, z = 0), y in [0, barY]
      if (b.y <= barY + GOAL.ballR * 0.4) {
        var sides = [-1, 1];
        for (var i = 0; i < 2; i++) {
          var s = sides[i];
          var px = s * postOffset;
          var dx = b.x - px;
          var dz = b.z;
          var dist = Math.hypot(dx, dz);
          if (dist < rSum && dist > 1e-5) {
            var pnx = dx / dist;
            var pnz = dz / dist;
            b.x = px + pnx * (rSum + 0.005);
            b.z = pnz * (rSum + 0.005);
            var pvn = b.vx * pnx + b.vz * pnz;
            if (pvn < 0) {
              var prest = 0.72;
              b.vx -= (1 + prest) * pvn * pnx;
              b.vz -= (1 + prest) * pvn * pnz;
              b.speed = Math.hypot(b.vx, b.vy, b.vz);
              b.squash = 0.9;
              b.kissedPost = true;
              b.postCd = 0.09;
              emit({
                type: 'postHit',
                part: s < 0 ? 'left' : 'right',
                x: s * GOAL.halfW,
                y: b.y,
                z: 0,
                speed: b.speed
              });
              return;
            }
          }
        }
      }
    }

    function recordGoal() {
      var b = sim.ball;
      b.scored = true;
      b.inGoal = true;
      sim.goals++;
      sim.streak++;
      if (sim.streak > sim.bestStreak) sim.bestStreak = sim.streak;
      sim.kickHistory.push('goal');

      if (sim.mode === 'duo') {
        if (sim.duo.shooter === 0) {
          sim.duo.p1Goals++;
          sim.duo.history[0].push('goal');
        } else {
          sim.duo.p2Goals++;
          sim.duo.history[1].push('goal');
        }
      }

      var topBin = Math.abs(b.x) > 2.35 && b.y > 1.55;
      var curveGoal = Math.abs(b.launchSpin) >= 0.45;
      var postKiss = Boolean(b.kissedPost);
      var sweetSpot = Boolean(b.sweetSpot);
      var streakBonus = Math.min(sim.streak - 1, 4) * 20;
      var pts = 100 + (topBin ? 50 : 0) + (curveGoal ? 40 : 0) + (postKiss ? 30 : 0) + (sim.fireBall ? 40 : 0) + (sweetSpot ? 25 : 0) + streakBonus;
      sim.score += pts;

      sim.keeper.state = 'sad';
      sim.netHit.active = true;
      sim.netHit.x = clamp(b.x, -GOAL.halfW, GOAL.halfW);
      sim.netHit.y = clamp(b.y, 0.2, GOAL.height);
      sim.netHit.strength = clamp(b.speed / 28, 0.35, 1.0);
      sim.netHit.age = 0;

      var label = 'هدف رائع! ⚽';
      if (topBin) label = 'في المقصّ! 🎯';
      else if (curveGoal) label = 'ركلة موز خارقة! 🍌';
      else if (postKiss) label = 'هدف من القائم! 💥';
      else if (sim.fireBall) label = 'هدف ناري! 🔥';
      else if (sweetSpot) label = 'تسديدة مثالية! ⚡';

      emit({
        type: 'goal',
        x: b.x,
        y: b.y,
        z: 0,
        speed: b.speed,
        speedKmh: b.speedKmh,
        sweetSpot: sweetSpot,
        points: pts,
        score: sim.score,
        streak: sim.streak,
        topBin: topBin,
        curveGoal: curveGoal,
        postKiss: postKiss,
        fireBall: sim.fireBall,
        shooter: sim.duo.shooter,
        label: label
      });

      if (sim.mode !== 'duo' && sim.streak >= 3 && !sim.fireBall) {
        sim.fireBall = true;
        emit({
          type: 'fireballOn',
          streak: sim.streak,
          label: 'كرة اللهب! 🔥'
        });
      }

      sim.phase = 'celebrate';
      sim.celebrateTimer = CELEBRATE_GOAL_S;
    }

    function enterSettle(reason, duration) {
      var b = sim.ball;
      if (sim.phase !== 'flight') return;
      b.missed = reason !== 'goal';
      sim.streak = 0;
      sim.fireBall = false;
      sim.kickHistory.push('miss');

      if (sim.mode === 'endless') {
        sim.lives = Math.max(0, sim.lives - 1);
      } else if (sim.mode === 'duo') {
        if (sim.duo.shooter === 0) sim.duo.history[0].push('miss');
        else sim.duo.history[1].push('miss');
      }

      if (reason !== 'save') {
        sim.keeper.state = 'celebrate';
        emit({
          type: 'miss',
          reason: reason,
          x: b.x,
          y: b.y,
          z: b.z
        });
      }

      sim.phase = 'celebrate';
      sim.celebrateTimer = duration;
    }

    function stepNetContainment(h) {
      var b = sim.ball;
      if (!b.inGoal) return;
      // Back net at z = -GOAL.depth
      var minZ = -GOAL.depth + GOAL.ballR;
      if (b.z < minZ) {
        b.z = minZ;
        sim.netHit.active = true;
        sim.netHit.x = clamp(b.x, -GOAL.halfW, GOAL.halfW);
        sim.netHit.y = clamp(b.y, 0.2, GOAL.height);
        sim.netHit.strength = Math.max(sim.netHit.strength, clamp(b.speed / 24, 0.4, 1.0));
        b.vz = -b.vz * 0.18;
        b.vx *= 0.45;
        b.vy *= 0.45;
      }
      // Side nets inside goal
      var maxSide = GOAL.halfW - GOAL.ballR;
      if (Math.abs(b.x) > maxSide) {
        b.x = (b.x > 0 ? 1 : -1) * maxSide;
        b.vx = -b.vx * 0.22;
        b.vz *= 0.65;
      }
      // Roof net inside goal
      var maxTop = GOAL.height - GOAL.ballR;
      if (b.y > maxTop) {
        b.y = maxTop;
        b.vy = -Math.abs(b.vy) * 0.22;
      }
      // Gentle net drag
      var netDamp = Math.max(0, 1 - 2.6 * h);
      b.vx *= netDamp;
      b.vz *= netDamp;
    }

    function advanceAfterCelebrate() {
      if (sim.mode === 'cup') {
        if (sim.kickIndex + 1 < sim.totalKicks) {
          sim.kickIndex++;
          applySetupForKick(LEVELS[sim.levelIndex]);
          emit({
            type: 'nextKick',
            kickIndex: sim.kickIndex,
            totalKicks: sim.totalKicks,
            shooter: 0
          });
        } else {
          var stars = computeCupStars(sim.score, sim.starThresholds);
          var outcome = stars >= 1 ? 'win' : 'lose';
          var coins = sim.goals * 8 + stars * 10 + Math.floor(sim.score / 120) + sim.coinsCollected;
          sim.phase = 'over';
          emit({
            type: 'roundEnd',
            outcome: outcome,
            stars: stars,
            coinsEarned: coins,
            score: sim.score,
            p1Goals: sim.goals,
            p2Goals: 0,
            levelIndex: sim.levelIndex
          });
        }
        return;
      }

      if (sim.mode === 'endless') {
        if (sim.lives <= 0) {
          var endCoins = sim.goals * 6 + sim.bestStreak * 4 + Math.floor(sim.score / 150) + sim.coinsCollected;
          sim.phase = 'over';
          emit({
            type: 'roundEnd',
            outcome: 'end',
            stars: 0,
            coinsEarned: endCoins,
            score: sim.score,
            p1Goals: sim.goals,
            p2Goals: 0,
            levelIndex: -1
          });
        } else {
          sim.kickIndex++;
          applySetupForKick(makeEndlessSetup(sim.kickIndex));
          emit({
            type: 'nextKick',
            kickIndex: sim.kickIndex,
            totalKicks: 0,
            shooter: 0
          });
        }
        return;
      }

      if (sim.mode === 'duo') {
        if (sim.duo.shooter === 0) sim.duo.p1Kicks++;
        else sim.duo.p2Kicks++;

        var equalKicks = sim.duo.p1Kicks === sim.duo.p2Kicks;
        var finishedRegulation = sim.duo.p1Kicks >= 5 && sim.duo.p2Kicks >= 5;

        if (finishedRegulation && equalKicks && sim.duo.p1Goals !== sim.duo.p2Goals) {
          sim.duo.winner = sim.duo.p1Goals > sim.duo.p2Goals ? 0 : 1;
          var duoCoins = Math.max(8, (sim.duo.p1Goals + sim.duo.p2Goals) * 4);
          sim.phase = 'over';
          emit({
            type: 'roundEnd',
            outcome: 'end',
            stars: 0,
            coinsEarned: duoCoins,
            score: sim.score,
            p1Goals: sim.duo.p1Goals,
            p2Goals: sim.duo.p2Goals,
            winner: sim.duo.winner,
            levelIndex: -1
          });
          return;
        }

        if (finishedRegulation && equalKicks && sim.duo.p1Goals === sim.duo.p2Goals) {
          sim.duo.suddenDeath = true;
          sim.totalKicks += 2;
        }

        sim.kickIndex++;
        sim.duo.shooter = sim.kickIndex % 2;
        sim.duo.keeper = 1 - sim.duo.shooter;
        applySetupForKick(makeDuoSetup(Math.floor(sim.kickIndex / 2)));
        emit({
          type: 'nextKick',
          kickIndex: sim.kickIndex,
          totalKicks: sim.totalKicks,
          shooter: sim.duo.shooter,
          suddenDeath: sim.duo.suddenDeath
        });
      }
    }

    function stepBallSub(h) {
      var b = sim.ball;
      var prevX = b.x;
      var prevY = b.y;
      var prevZ = b.z;

      b.flightTime += h;
      if (b.postCd > 0) b.postCd = Math.max(0, b.postCd - h);
      if (b.squash > 0) b.squash = Math.max(0, b.squash - h * 5.2);

      var effWind = b.inGoal ? 0 : sim.wind;
      stepFreeFlightSub(b, h, effWind);

      // Ground bounce & turf friction
      if (b.y < GOAL.ballR) {
        b.y = GOAL.ballR;
        if (b.vy < -0.85) {
          b.vy = -b.vy * 0.56;
          b.vx *= 0.88;
          b.vz *= 0.88;
          b.squash = Math.max(b.squash, clamp(Math.abs(b.vy) * 0.08, 0.15, 0.75));
        } else {
          b.vy = 0;
          var rollFriction = Math.max(0, 1 - 1.4 * h);
          b.vx *= rollFriction;
          b.vz *= rollFriction;
        }
      }

      // Update visual ball rotation
      b.speed = Math.hypot(b.vx, b.vy, b.vz);
      b.rotX += (b.vz / GOAL.ballR) * h;
      b.rotZ -= (b.vx / GOAL.ballR) * h;
      b.rotY += b.spin * 16.0 * h;

      if (sim.phase === 'celebrate') {
        stepNetContainment(h);
        return;
      }

      // Active flight checks
      checkCoinCollisions(prevX, prevY, prevZ);
      checkTargetHits(prevX, prevY, prevZ);
      checkWallCollisions(prevZ);
      checkKeeperCollision(prevZ);
      if (sim.phase !== 'flight') return;

      checkGoalFrameCollisions();

      // Goal line crossing check
      if (!b.scored && !b.saved && !b.passedOutside && b.z <= 0) {
        var mouthHalfW = GOAL.halfW - GOAL.ballR * 0.35;
        var mouthH = GOAL.height - GOAL.ballR * 0.35;
        // Interpolate crossing at z = 0
        var crossX = b.x;
        var crossY = b.y;
        if (prevZ > 0 && prevZ > b.z) {
          var f = prevZ / (prevZ - b.z);
          crossX = lerp(prevX, b.x, f);
          crossY = lerp(prevY, b.y, f);
        }
        if (Math.abs(crossX) < mouthHalfW && crossY < mouthH && crossY >= 0) {
          b.x = crossX;
          b.y = crossY;
          recordGoal();
          stepNetContainment(h);
          return;
        } else {
          b.passedOutside = true;
        }
      }

      // Settle / miss conditions
      if (b.z <= -0.75 && !b.scored) {
        enterSettle(b.y > GOAL.height ? 'over' : 'wide', CELEBRATE_MISS_S);
      } else if (Math.abs(b.x) > 11.5 || b.z > sim.spot.z + 4.5) {
        enterSettle('wide', CELEBRATE_MISS_S);
      } else if (b.blockedByWall && b.flightTime > 0.32 && (b.vz >= -0.3 || b.speed < 2.2)) {
        enterSettle('wall', CELEBRATE_MISS_S);
      } else if (b.kissedPost && b.z > 0.35 && b.vz >= 0) {
        enterSettle('post', CELEBRATE_MISS_S);
      } else if (b.flightTime > 2.8 || (b.flightTime > 0.45 && b.speed < 1.1)) {
        enterSettle('stopped', CELEBRATE_MISS_S);
      }
    }

    function step(dt) {
      var clampedDt = clamp(Number(dt) || 0, 0, 0.1);
      if (clampedDt <= 0 || sim.phase === 'over') return getState();

      sim.time += clampedDt;
      if (sim.netHit.active) {
        sim.netHit.age += clampedDt;
      }

      if (sim.phase === 'aim') {
        updateTargetsAndWall(clampedDt, false);
        updateKeeper(clampedDt);
        return getState();
      }

      var subSteps = Math.max(1, Math.ceil(clampedDt / FIXED_DT));
      var h = clampedDt / subSteps;

      for (var i = 0; i < subSteps; i++) {
        if (sim.phase === 'flight') {
          updateTargetsAndWall(h, true);
          updateKeeper(h);
          stepBallSub(h);
        } else if (sim.phase === 'celebrate') {
          updateTargetsAndWall(h, true);
          updateKeeper(h);
          stepBallSub(h);
          sim.celebrateTimer -= h;
          if (sim.celebrateTimer <= 0) {
            advanceAfterCelebrate();
            break;
          }
        } else {
          break;
        }
      }

      return getState();
    }

    function drainEvents() {
      var out = events.slice();
      events.length = 0;
      return out;
    }

    function getKickerState() {
      var kState = 'ready';
      var kAnim = 0;
      if (sim.phase === 'aim') {
        if (sim.aim.charging) {
          kState = 'charge';
          kAnim = clamp((sim.aim.power - 0.35) / 0.65, 0, 1);
        } else {
          kState = 'ready';
          kAnim = 0;
        }
      } else if (sim.phase === 'flight') {
        kState = 'kick';
        kAnim = clamp(sim.ball.flightTime / 0.34, 0, 1);
      } else if (sim.phase === 'celebrate') {
        kState = sim.ball.scored ? 'celebrate' : 'sad';
        var dur = sim.ball.scored ? CELEBRATE_GOAL_S : CELEBRATE_MISS_S;
        kAnim = clamp(1 - sim.celebrateTimer / dur, 0, 1);
      } else {
        kState = sim.ball.scored ? 'celebrate' : 'sad';
        kAnim = 1;
      }
      return {
        x: sim.spot.x - 0.86,
        y: 0,
        z: sim.spot.z + 0.98,
        rotY: -0.48,
        state: kState,
        anim: kAnim,
        team: sim.duo.active ? sim.duo.shooter : 0
      };
    }

    function getState() {
      var stars = sim.mode === 'cup' ? computeCupStars(sim.score, sim.starThresholds) : 0;
      return {
        mode: sim.mode,
        phase: sim.phase,
        time: sim.time,
        theme: sim.theme,
        worldIndex: sim.worldIndex,
        worldName: sim.worldName,
        roundId: sim.roundId,
        levelIndex: sim.levelIndex,
        levelTitle: sim.levelTitle,
        starThresholds: sim.starThresholds.slice(),
        stars: stars,
        score: sim.score,
        coinsCollected: sim.coinsCollected,
        streak: sim.streak,
        bestStreak: sim.bestStreak,
        fireBall: sim.fireBall,
        lives: sim.lives,
        maxLives: sim.maxLives,
        kickIndex: sim.kickIndex,
        totalKicks: sim.totalKicks,
        kickHistory: sim.kickHistory.slice(),
        shots: sim.shots,
        goals: sim.goals,
        duo: {
          active: sim.duo.active,
          shooter: sim.duo.shooter,
          keeper: sim.duo.keeper,
          p1Goals: sim.duo.p1Goals,
          p2Goals: sim.duo.p2Goals,
          p1Kicks: sim.duo.p1Kicks,
          p2Kicks: sim.duo.p2Kicks,
          suddenDeath: sim.duo.suddenDeath,
          winner: sim.duo.winner,
          history: [sim.duo.history[0].slice(), sim.duo.history[1].slice()]
        },
        wind: sim.wind,
        aim: {
          yaw: sim.aim.yaw,
          loft: sim.aim.loft,
          spin: sim.aim.spin,
          power: sim.aim.power,
          charging: sim.aim.charging
        },
        ball: {
          x: sim.ball.x,
          y: sim.ball.y,
          z: sim.ball.z,
          vx: sim.ball.vx,
          vy: sim.ball.vy,
          vz: sim.ball.vz,
          r: sim.ball.r,
          spin: sim.ball.spin,
          topSpin: sim.ball.topSpin,
          rotX: sim.ball.rotX,
          rotY: sim.ball.rotY,
          rotZ: sim.ball.rotZ,
          rx: sim.ball.rotX,
          ry: sim.ball.rotY,
          rz: sim.ball.rotZ,
          squash: sim.ball.squash,
          speed: sim.ball.speed,
          fireBall: sim.fireBall,
          inGoal: sim.ball.inGoal
        },
        spot: {
          x: sim.spot.x,
          y: sim.spot.y,
          z: sim.spot.z
        },
        keeper: {
          x: sim.keeper.x,
          y: sim.keeper.y,
          z: sim.keeper.z,
          vx: sim.keeper.vx,
          vy: sim.keeper.vy,
          state: sim.keeper.state,
          diveProgress: sim.keeper.diveProgress,
          diveHigh: sim.keeper.diveHigh,
          reach: sim.keeper.reach,
          dirX: sim.keeper.dirX,
          hopPhase: sim.keeper.hopPhase
        },
        wall: sim.wall.map(function (w) {
          return {
            index: w.index,
            x: w.x,
            y: w.y,
            z: w.z,
            baseX: w.baseX,
            offsetX: w.offsetX,
            width: w.width,
            height: w.height,
            behavior: w.behavior,
            shield: w.shield,
            stunned: w.stunned,
            smashed: w.smashed,
            vx: w.vx,
            vy: w.vy
          };
        }),
        targets: sim.targets.map(function (t) {
          return {
            index: t.index,
            x: t.x,
            y: t.y,
            z: t.z,
            baseX: t.baseX,
            baseY: t.baseY,
            r: t.r,
            mult: t.mult,
            moveAmpX: t.moveAmpX,
            moveAmpY: t.moveAmpY,
            speed: t.speed,
            hit: t.hit,
            pulse: t.pulse
          };
        }),
        coins: sim.coins.map(function (c) {
          return {
            index: c.index,
            x: c.x,
            y: c.y,
            z: c.z,
            r: c.r,
            collected: c.collected,
            phase: c.phase
          };
        }),
        kicker: getKickerState(),
        netHit: {
          active: sim.netHit.active,
          x: sim.netHit.x,
          y: sim.netHit.y,
          strength: sim.netHit.strength,
          age: sim.netHit.age
        }
      };
    }

    // Initialize clean default stage so attract camera on title screen has full valid state
    startCup(0);

    return {
      startCup: startCup,
      startEndless: startEndless,
      startDuo: startDuo,
      setAim: setAim,
      previewArc: previewArc,
      aimForTarget: aimForTarget,
      setKeeperInput: setKeeperInput,
      shoot: shoot,
      nudgeFlightSpin: nudgeFlightSpin,
      step: step,
      drainEvents: drainEvents,
      getState: getState
    };
  }

  var FreeKickEngine = {
    GOAL: GOAL,
    WORLDS: WORLDS,
    LEVELS: LEVELS,
    BALL_SKINS: BALL_SKINS,
    FIXED_DT: FIXED_DT,
    clamp: clamp,
    lerp: lerp,
    create: create
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = FreeKickEngine;
  if (typeof globalThis !== 'undefined') globalThis.FreeKickEngine = FreeKickEngine;
  if (root) root.FreeKickEngine = FreeKickEngine;
})(typeof window !== 'undefined' ? window : globalThis);

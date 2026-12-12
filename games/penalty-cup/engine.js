/* Penalty Cup (كأس الترجيح) — Pure 2.5D penalty shootout physics, AI & modes engine.
 * Classic IIFE script: zero DOM, zero network, zero audio, zero Kit calls. */
(function (root) {
  'use strict';

  var ZONES = [
    { zone: 0, gx: -0.78, gy: 0.78, label: 'أعلى اليسار' },
    { zone: 1, gx: 0, gy: 0.78, label: 'أعلى الوسط' },
    { zone: 2, gx: 0.78, gy: 0.78, label: 'أعلى اليمين' },
    { zone: 3, gx: -0.78, gy: 0.24, label: 'أسفل اليسار' },
    { zone: 4, gx: 0, gy: 0.24, label: 'أسفل الوسط' },
    { zone: 5, gx: 0.78, gy: 0.24, label: 'أسفل اليمين' }
  ];

  var ROUNDS = [
    {
      id: 'c1',
      index: 0,
      stageLabel: 'ثمن النهائي',
      teamName: 'نمور المدرسة',
      mascot: 'tiger',
      theme: 'school',
      colors: ['#ff9f1a', '#1e272e'],
      keeperSpeed: 0.58,
      feintRate: 0.0,
      chipRate: 0.0,
      tellLead: 0.62,
      starThresholds: [180, 340, 500]
    },
    {
      id: 'c2',
      index: 1,
      stageLabel: 'ربع النهائي',
      teamName: 'قراصنة الميناء',
      mascot: 'pirate',
      theme: 'harbor',
      colors: ['#ef4444', '#0f172a'],
      keeperSpeed: 0.70,
      feintRate: 0.18,
      chipRate: 0.12,
      tellLead: 0.50,
      starThresholds: [220, 390, 560]
    },
    {
      id: 'c3',
      index: 2,
      stageLabel: 'نصف النهائي',
      teamName: 'نينجا السحاب',
      mascot: 'ninja',
      theme: 'dojo',
      colors: ['#8b5cf6', '#00f5d4'],
      keeperSpeed: 0.80,
      feintRate: 0.38,
      chipRate: 0.25,
      tellLead: 0.40,
      starThresholds: [250, 430, 610]
    },
    {
      id: 'c4',
      index: 3,
      stageLabel: 'مباراة القمّة',
      teamName: 'آليّو التيربو',
      mascot: 'mech',
      theme: 'neon',
      colors: ['#00bbf9', '#f72585'],
      keeperSpeed: 0.88,
      feintRate: 0.48,
      chipRate: 0.22,
      tellLead: 0.33,
      starThresholds: [280, 460, 650]
    },
    {
      id: 'c5',
      index: 4,
      stageLabel: 'نهائي الكأس',
      teamName: 'أساطير الذهب',
      mascot: 'king',
      theme: 'final',
      colors: ['#ffd32a', '#7c2d12'],
      keeperSpeed: 0.95,
      feintRate: 0.58,
      chipRate: 0.30,
      tellLead: 0.27,
      starThresholds: [320, 500, 700]
    }
  ];

  var GLOVE_SKINS = [
    { id: 'classic', name: 'قفاز البطولة', cost: 0, colors: ['#1dd1a1', '#ffd32a', '#ffffff'] },
    { id: 'tiger', name: 'مخلب النمر', cost: 60, colors: ['#ff9f1a', '#1e272e', '#fff200'] },
    { id: 'cyber', name: 'قفاز النيون', cost: 120, colors: ['#00f5d4', '#f72585', '#7b2cbf'] },
    { id: 'frost', name: 'قبضة الجليد', cost: 180, colors: ['#48dbfb', '#0abde3', '#ffffff'] },
    { id: 'lava', name: 'قبضة البركان', cost: 260, colors: ['#ff4d4d', '#ff9f1a', '#fffa65'] },
    { id: 'royal', name: 'القفاز الملكي', cost: 360, colors: ['#ffd32a', '#8b5cf6', '#fffbeb'] }
  ];

  var TIMING_CYCLE_S = 1.05;
  var READY_DURATION_S = 0.35;
  var RUNUP_DURATION_S = 0.24;
  var CELEBRATE_GOAL_S = 1.1;
  var CELEBRATE_SAVE_S = 1.05;
  var CELEBRATE_MISS_S = 0.95;
  var PARRY_WINDOW_S = 0.22;
  var PARRY_COOLDOWN_S = 0.32;
  var DUO_LOCK_TIMEOUT_S = 6.0;
  var MAX_REGULATION = 5;
  var DUO_MAX_REGULATION = 3;
  var MAX_SUDDEN_DEATH_PAIRS = 12;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function zoneToCoord(zone) {
    var idx = clamp(Math.floor(Number(zone) || 0), 0, 5);
    return {
      gx: ZONES[idx].gx,
      gy: ZONES[idx].gy,
      zone: idx
    };
  }

  function coordToZone(gx, gy) {
    var x = Number(gx) || 0;
    var y = Number(gy);
    if (Number.isNaN(y)) y = 0.5;
    var row = y >= 0.5 ? 0 : 1;
    var col = x < -0.35 ? 0 : x > 0.35 ? 2 : 1;
    return row * 3 + col;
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

  function computeCupStars(score, thresholds) {
    if (!thresholds || thresholds.length < 3) return 0;
    if (score >= thresholds[2]) return 3;
    if (score >= thresholds[1]) return 2;
    if (score >= thresholds[0]) return 1;
    return 0;
  }

  function normalizeDda(ddaOpts) {
    if (!ddaOpts || typeof ddaOpts !== 'object') {
      return { assist: 0, aiScale: 1 };
    }
    return {
      assist: clamp(typeof ddaOpts.assist === 'number' ? ddaOpts.assist : 0, 0, 1),
      aiScale: clamp(typeof ddaOpts.aiScale === 'number' ? ddaOpts.aiScale : 1, 0.65, 1.2)
    };
  }

  function create(opts) {
    opts = opts || {};
    var baseSeed = typeof opts.seed === 'number' ? (opts.seed >>> 0) : 0x2026cafe;
    var rng = makeRng(baseSeed);

    var events = [];
    var chargeClock = 0;
    var parryCooldown = 0;
    var phaseTimer = 0;
    var phaseDuration = 0;
    var survivalTurnIndex = 0;
    var consecutivePanenkas = 0;

    // Private active shot & keeper plan (never leaked before duo reveal)
    var shotPlan = {
      role: 'strike',
      shooter: 0,
      targetGx: 0,
      targetGy: 0.5,
      style: 'power',
      speedKmh: 100,
      sweetSpot: false,
      flightDuration: 0.45,
      keeperStartGx: 0,
      keeperStartGy: 0.35,
      keeperTargetGx: 0,
      keeperTargetGy: 0.35,
      keeperDiveState: 'idle',
      duoShooterZone: 1,
      duoKeeperZone: 4,
      fakeGx: 0,
      fakeGy: 0.5,
      resolved: false,
      reboundVx: 0,
      reboundVy: 0,
      reboundVz: 0
    };

    var duoPendingShooter = null;
    var duoPendingKeeper = null;

    var sim = {
      mode: 'cup',
      roundId: 'c1',
      roundIndex: 0,
      stageLabel: ROUNDS[0].stageLabel,
      teamName: ROUNDS[0].teamName,
      mascot: ROUNDS[0].mascot,
      theme: ROUNDS[0].theme,
      turnRole: 'strike',
      phase: 'aim',
      time: 0,
      flipAnim: 0,
      dda: { assist: 0, aiScale: 1 },
      score: 0,
      streak: 0,
      bestStreak: 0,
      superMeter: 0,
      lives: 0,
      maxLives: 0,
      starThresholds: ROUNDS[0].starThresholds.slice(),
      shots: 0,
      goals: 0,
      saves: 0,
      goldenCatches: 0,
      coinsCollected: 0,
      shootout: {
        p1Goals: 0,
        p2Goals: 0,
        p1Kicks: 0,
        p2Kicks: 0,
        maxRegulation: MAX_REGULATION,
        suddenDeath: false,
        clinched: false,
        p1History: [],
        p2History: [],
        winner: -1
      },
      aim: {
        gx: 0.78,
        gy: 0.78,
        zone: 2,
        style: 'power',
        timingRing: 1.0,
        charging: false,
        sweetSpot: false
      },
      gloves: {
        gx: 0,
        gy: 0.42,
        zone: 4,
        parryTimer: 0,
        catchFlash: 0
      },
      telegraph: {
        active: false,
        shownGx: 0,
        shownGy: 0.5,
        feinting: false,
        feintSwitched: false,
        isPanenka: false,
        progress: 0,
        radius: 1.0
      },
      ball: {
        gx: 0,
        gy: 0.06,
        z: 1.0,
        startGx: 0,
        startGy: 0.06,
        spin: 0,
        style: 'power',
        speedKmh: 0,
        visible: true,
        stuckInGloves: false,
        hitPost: false
      },
      keeper: {
        gx: 0,
        gy: 0.35,
        state: 'idle',
        diveProgress: 0,
        mascot: ROUNDS[0].mascot
      },
      striker: {
        progress: 0,
        state: 'ready',
        feintFlash: 0,
        mascot: 'player'
      },
      netHit: {
        active: false,
        gx: 0,
        gy: 0.5,
        strength: 0,
        age: 0
      },
      duo: {
        active: false,
        shooter: 0,
        keeper: 1,
        keeperLane: 0,
        keeperGx: 0,
        keeperGy: 0.56,
        keeperDived: false,
        shooterLocked: false,
        keeperLocked: false,
        timer: DUO_LOCK_TIMEOUT_S,
        revealed: true
      }
    };

    function emit(ev) {
      events.push(ev);
    }

    function currentRoundDef() {
      if (sim.mode === 'cup') {
        return ROUNDS[clamp(sim.roundIndex, 0, ROUNDS.length - 1)];
      }
      if (sim.mode === 'endless') {
        var tier = clamp(Math.floor(survivalTurnIndex / 4), 0, ROUNDS.length - 1);
        return ROUNDS[tier];
      }
      var duoIdx = Math.floor((sim.shootout.p1Kicks + sim.shootout.p2Kicks) / 2) % ROUNDS.length;
      return ROUNDS[duoIdx];
    }

    function syncBossMetadata() {
      var r = currentRoundDef();
      sim.mascot = r.mascot;
      sim.theme = r.theme;
      sim.keeper.mascot = r.mascot;
      if (sim.mode === 'cup') {
        sim.stageLabel = r.stageLabel;
        sim.teamName = r.teamName;
      } else if (sim.mode === 'endless') {
        sim.stageLabel = 'تحدّي الصمود';
        sim.teamName = r.teamName;
      } else {
        sim.stageLabel = 'تحدّي صديقك';
        sim.teamName = 'مواجهة لاعبين';
      }
    }

    function addSuperMeter(amount) {
      if (sim.mode === 'duo' || amount <= 0) return;
      var before = sim.superMeter;
      sim.superMeter = clamp(sim.superMeter + amount, 0, 100);
      if (before < 100 && sim.superMeter >= 100) {
        emit({
          type: 'superReady',
          superMeter: 100,
          label: 'تسديدة الصاعقة جاهزة! ⚡'
        });
      }
    }

    function checkSurvivalHeal() {
      if (sim.mode !== 'endless') return;
      if (sim.streak > 0 && sim.streak % 3 === 0 && sim.lives < sim.maxLives) {
        sim.lives = Math.min(sim.maxLives, sim.lives + 1);
        emit({
          type: 'heartHeal',
          lives: sim.lives,
          maxLives: sim.maxLives,
          streak: sim.streak,
          label: 'استعادة قلب! ❤️'
        });
      }
    }

    function resetBallAndEntitiesForTurn() {
      sim.ball.gx = 0;
      sim.ball.gy = 0.06;
      sim.ball.z = 1.0;
      sim.ball.startGx = 0;
      sim.ball.startGy = 0.06;
      sim.ball.spin = 0;
      sim.ball.style = 'power';
      sim.ball.speedKmh = 0;
      sim.ball.visible = true;
      sim.ball.stuckInGloves = false;
      sim.ball.hitPost = false;

      sim.netHit.active = false;
      sim.netHit.strength = 0;
      sim.netHit.age = 0;

      sim.telegraph.active = false;
      sim.telegraph.feinting = false;
      sim.telegraph.feintSwitched = false;
      sim.telegraph.isPanenka = false;
      sim.telegraph.progress = 0;
      sim.telegraph.radius = 1.0;

      sim.keeper.gx = 0;
      sim.keeper.gy = 0.35;
      sim.keeper.state = 'idle';
      sim.keeper.diveProgress = 0;

      sim.striker.progress = 0;
      sim.striker.state = 'ready';
      sim.striker.feintFlash = 0;

      sim.aim.charging = false;
      sim.aim.timingRing = 1.0;
      sim.aim.sweetSpot = false;
      if (sim.aim.style === 'super' && sim.superMeter < 100) {
        sim.aim.style = 'power';
      }
      chargeClock = 0;
      shotPlan.resolved = false;
    }

    function setupStrikeTurn() {
      syncBossMetadata();
      sim.turnRole = 'strike';
      sim.phase = 'aim';
      resetBallAndEntitiesForTurn();
      sim.aim.style = 'power';
      sim.striker.mascot = 'player';
      sim.keeper.state = 'taunt';
      phaseTimer = 0;
      phaseDuration = 0;
      emit({
        type: 'turnStart',
        turnRole: 'strike',
        shooter: 0,
        keeper: 1,
        kickNumber: sim.shootout.p1Kicks + 1,
        suddenDeath: sim.shootout.suddenDeath,
        mascot: sim.mascot
      });
    }

    function setupKeepTurn() {
      syncBossMetadata();
      sim.turnRole = 'keep';
      sim.phase = 'ready';
      resetBallAndEntitiesForTurn();
      sim.striker.mascot = sim.mascot;
      sim.gloves.parryTimer = 0;
      sim.gloves.catchFlash = 0;
      parryCooldown = 0;

      var r = currentRoundDef();
      var aiScale = sim.dda.aiScale;

      // Decide rival's shot target, Panenka chip, and feint
      var isPanenka = rng() < clamp(r.chipRate * aiScale, 0, 0.45);
      var realGx = 0;
      var realGy = 0.5;
      var realZone = 1;
      if (isPanenka) {
        realZone = 1;
        realGx = Number(((rng() * 2 - 1) * 0.14).toFixed(3));
        realGy = Number((0.72 + rng() * 0.12).toFixed(3));
      } else {
        // Favor corners on higher tiers, mix all 6 zones
        var zoneOrder = [0, 2, 3, 5, 1, 4];
        var pickBias = rng() < 0.78 ? Math.floor(rng() * 4) : 4 + Math.floor(rng() * 2);
        realZone = zoneOrder[pickBias];
        var zc = zoneToCoord(realZone);
        realGx = clamp(zc.gx + (rng() * 2 - 1) * 0.08, -0.92, 0.92);
        realGy = clamp(zc.gy + (rng() * 2 - 1) * 0.08, 0.14, 0.88);
      }

      var feinting = !isPanenka && rng() < clamp(r.feintRate * aiScale, 0, 0.75);
      var fakeGx = realGx;
      var fakeGy = realGy;
      if (feinting) {
        var fakeZone = realZone;
        if (realGx < -0.2) fakeZone = rng() < 0.5 ? 2 : 5;
        else if (realGx > 0.2) fakeZone = rng() < 0.5 ? 0 : 3;
        else fakeZone = rng() < 0.5 ? 0 : 2;
        var fzc = zoneToCoord(fakeZone);
        fakeGx = clamp(fzc.gx + (rng() * 2 - 1) * 0.06, -0.90, 0.90);
        fakeGy = clamp(fzc.gy + (rng() * 2 - 1) * 0.06, 0.16, 0.86);
      }

      shotPlan.role = 'keep';
      shotPlan.shooter = 1;
      shotPlan.targetGx = realGx;
      shotPlan.targetGy = realGy;
      shotPlan.fakeGx = fakeGx;
      shotPlan.fakeGy = fakeGy;
      shotPlan.style = isPanenka ? 'panenka' : 'power';
      shotPlan.speedKmh = isPanenka ? 62 : Math.round(96 + r.keeperSpeed * 30 * clamp(aiScale, 0.8, 1.15));
      shotPlan.sweetSpot = false;
      shotPlan.flightDuration = isPanenka
        ? 0.66
        : clamp(0.62 - r.keeperSpeed * 0.17 * clamp(aiScale, 0.75, 1.15), 0.44, 0.60);
      shotPlan.resolved = false;

      sim.telegraph.active = false;
      sim.telegraph.shownGx = feinting ? fakeGx : realGx;
      sim.telegraph.shownGy = feinting ? fakeGy : realGy;
      sim.telegraph.feinting = feinting;
      sim.telegraph.feintSwitched = false;
      sim.telegraph.isPanenka = isPanenka;
      sim.telegraph.progress = 0;
      sim.telegraph.radius = 1.0;

      phaseTimer = 0;
      phaseDuration = READY_DURATION_S;

      emit({
        type: 'turnStart',
        turnRole: 'keep',
        shooter: 1,
        keeper: 0,
        kickNumber: sim.shootout.p2Kicks + 1,
        suddenDeath: sim.shootout.suddenDeath,
        mascot: sim.mascot
      });
    }

    function setupDuoTurn() {
      syncBossMetadata();
      sim.turnRole = 'duo';
      sim.phase = 'aim';
      resetBallAndEntitiesForTurn();
      var defZone = (sim.shots % 2 === 0) ? 2 : 0;
      var defCoord = zoneToCoord(defZone);
      sim.aim.gx = defCoord.gx;
      sim.aim.gy = defCoord.gy;
      sim.aim.zone = defZone;
      sim.aim.style = 'power';
      sim.striker.mascot = sim.duo.shooter === 0 ? 'player' : sim.mascot;
      sim.duo.keeperLane = 0;
      sim.duo.keeperGx = 0;
      sim.duo.keeperGy = 0.56;
      sim.duo.keeperDived = false;
      sim.duo.shooterLocked = false;
      sim.duo.keeperLocked = false;
      sim.duo.timer = DUO_LOCK_TIMEOUT_S;
      sim.duo.revealed = true;
      duoPendingShooter = null;
      duoPendingKeeper = null;
      phaseTimer = 0;
      phaseDuration = 0;
      emit({
        type: 'turnStart',
        turnRole: 'duo',
        shooter: sim.duo.shooter,
        keeper: sim.duo.keeper,
        kickNumber: sim.duo.shooter === 0 ? sim.shootout.p1Kicks + 1 : sim.shootout.p2Kicks + 1,
        suddenDeath: sim.shootout.suddenDeath,
        mascot: sim.mascot
      });
    }

    function resetCommonState(mode, ddaOpts) {
      events.length = 0;
      sim.mode = mode;
      sim.dda = mode === 'duo' ? { assist: 0, aiScale: 1 } : normalizeDda(ddaOpts);
      sim.time = 0;
      sim.flipAnim = 0;
      sim.score = 0;
      sim.streak = 0;
      sim.bestStreak = 0;
      sim.superMeter = 0;
      sim.shots = 0;
      sim.goals = 0;
      sim.saves = 0;
      sim.goldenCatches = 0;
      sim.coinsCollected = 0;
      survivalTurnIndex = 0;
      consecutivePanenkas = 0;
      parryCooldown = 0;
      chargeClock = 0;
      sim.shootout = {
        p1Goals: 0,
        p2Goals: 0,
        p1Kicks: 0,
        p2Kicks: 0,
        maxRegulation: mode === 'duo' ? DUO_MAX_REGULATION : MAX_REGULATION,
        suddenDeath: false,
        clinched: false,
        p1History: [],
        p2History: [],
        winner: -1
      };
      sim.aim = {
        gx: 0.78,
        gy: 0.78,
        zone: 2,
        style: 'power',
        timingRing: 1.0,
        charging: false,
        sweetSpot: false
      };
      sim.gloves = {
        gx: 0,
        gy: 0.42,
        zone: 4,
        parryTimer: 0,
        catchFlash: 0
      };
      sim.duo = {
        active: mode === 'duo',
        shooter: 0,
        keeper: 1,
        keeperLane: 0,
        keeperGx: 0,
        keeperGy: 0.56,
        keeperDived: false,
        shooterLocked: false,
        keeperLocked: false,
        timer: DUO_LOCK_TIMEOUT_S,
        revealed: true
      };
    }

    function startCup(roundIndex, ddaOpts) {
      var idx = clamp(Math.floor(Number(roundIndex) || 0), 0, ROUNDS.length - 1);
      rng = makeRng((baseSeed ^ ((idx + 1) * 0x517cc1b7)) >>> 0);
      resetCommonState('cup', ddaOpts);
      sim.roundIndex = idx;
      sim.roundId = ROUNDS[idx].id;
      sim.starThresholds = ROUNDS[idx].starThresholds.slice();
      sim.lives = 0;
      sim.maxLives = 0;
      setupStrikeTurn();
      return getState();
    }

    function startSurvival(ddaOpts) {
      rng = makeRng((baseSeed ^ 0x6a09e667) >>> 0);
      resetCommonState('endless', ddaOpts);
      sim.roundIndex = -1;
      sim.roundId = 'endless';
      sim.starThresholds = [0, 0, 0];
      sim.lives = 3;
      sim.maxLives = 3;
      setupStrikeTurn();
      return getState();
    }

    function startDuo() {
      rng = makeRng((baseSeed ^ 0xbb67ae85) >>> 0);
      resetCommonState('duo', null);
      sim.roundIndex = -1;
      sim.roundId = 'duo';
      sim.starThresholds = [0, 0, 0];
      sim.lives = 0;
      sim.maxLives = 0;
      sim.duo.active = true;
      sim.duo.shooter = 0;
      sim.duo.keeper = 1;
      setupDuoTurn();
      return getState();
    }

    function setAim(patch) {
      if (!patch || typeof patch !== 'object') return sim.aim;
      if (typeof patch.zone === 'number' && !Number.isNaN(patch.zone)) {
        var zc = zoneToCoord(patch.zone);
        sim.aim.gx = zc.gx;
        sim.aim.gy = zc.gy;
        sim.aim.zone = zc.zone;
      }
      if (typeof patch.gx === 'number' && !Number.isNaN(patch.gx)) {
        sim.aim.gx = clamp(patch.gx, -1.18, 1.18);
        sim.aim.zone = coordToZone(sim.aim.gx, sim.aim.gy);
      }
      if (typeof patch.gy === 'number' && !Number.isNaN(patch.gy)) {
        sim.aim.gy = clamp(patch.gy, 0.04, 1.18);
        sim.aim.zone = coordToZone(sim.aim.gx, sim.aim.gy);
      }
      if (typeof patch.style === 'string') {
        if (patch.style === 'super') {
          if (sim.superMeter >= 100) sim.aim.style = 'super';
        } else if (patch.style === 'panenka' || patch.style === 'power') {
          sim.aim.style = patch.style;
        }
      }
      if (typeof patch.charging === 'boolean') {
        if (patch.charging && !sim.aim.charging) {
          chargeClock = 0;
          sim.aim.timingRing = 1.0;
          sim.aim.sweetSpot = false;
        } else if (!patch.charging) {
          chargeClock = 0;
          sim.aim.timingRing = 1.0;
          sim.aim.sweetSpot = false;
        }
        sim.aim.charging = patch.charging;
      }
      return sim.aim;
    }

    function setGloves(patch) {
      if (!patch || typeof patch !== 'object') return sim.gloves;
      if (typeof patch.zone === 'number' && !Number.isNaN(patch.zone)) {
        var zc = zoneToCoord(patch.zone);
        sim.gloves.gx = zc.gx;
        sim.gloves.gy = zc.gy;
        sim.gloves.zone = zc.zone;
      }
      if (typeof patch.gx === 'number' && !Number.isNaN(patch.gx)) {
        sim.gloves.gx = clamp(patch.gx, -1.08, 1.08);
        sim.gloves.zone = coordToZone(sim.gloves.gx, sim.gloves.gy);
      }
      if (typeof patch.gy === 'number' && !Number.isNaN(patch.gy)) {
        sim.gloves.gy = clamp(patch.gy, 0.06, 1.05);
        sim.gloves.zone = coordToZone(sim.gloves.gx, sim.gloves.gy);
      }
      return sim.gloves;
    }

    function parry() {
      if (sim.turnRole !== 'keep') return false;
      if (sim.phase !== 'ready' && sim.phase !== 'telegraph' && sim.phase !== 'flight') return false;
      if (parryCooldown > 0) return false;
      sim.gloves.parryTimer = PARRY_WINDOW_S;
      parryCooldown = PARRY_COOLDOWN_S;
      return true;
    }

    function applyStrikeDdaAssist(gx, gy) {
      var assist = sim.dda.assist;
      if (sim.mode === 'duo' || assist <= 0) {
        return { gx: gx, gy: gy };
      }
      var rx = gx;
      var ry = gy;
      // Gently rescue shots grazing posts/crossbar or slightly wide/over
      if (Math.abs(rx) > 0.94 && Math.abs(rx) <= 1.12 + assist * 0.08) {
        var sign = rx >= 0 ? 1 : -1;
        rx = lerp(rx, sign * 0.90, clamp(assist * 1.15, 0, 1));
      }
      if (ry > 0.94 && ry <= 1.12 + assist * 0.08) {
        ry = lerp(ry, 0.90, clamp(assist * 1.15, 0, 1));
      }
      return { gx: rx, gy: ry };
    }

    function setDuoKeeper(patch) {
      if (sim.mode !== 'duo') return sim.duo;
      if (sim.phase !== 'aim' && sim.phase !== 'runup' && sim.phase !== 'flight') return sim.duo;
      if (sim.phase === 'flight' && phaseDuration > 0 && (phaseTimer / phaseDuration) >= 0.80) return sim.duo;
      patch = patch || {};
      var lane = sim.duo.keeperLane;
      var gy = sim.duo.keeperGy;
      if (typeof patch.lane === 'number' && !Number.isNaN(patch.lane)) {
        lane = clamp(Math.round(patch.lane), -1, 1);
        gy = lane === 0 ? 0.56 : 0.48;
      } else if (typeof patch.zone === 'number' && !Number.isNaN(patch.zone)) {
        var zc = zoneToCoord(patch.zone);
        lane = zc.gx < -0.3 ? -1 : zc.gx > 0.3 ? 1 : 0;
        gy = zc.gy;
      }
      if (typeof patch.gy === 'number' && !Number.isNaN(patch.gy)) {
        gy = clamp(patch.gy, 0.16, 0.88);
      }
      var gx = lane < 0 ? -0.78 : lane > 0 ? 0.78 : 0;
      sim.duo.keeperLane = lane;
      sim.duo.keeperGx = gx;
      sim.duo.keeperGy = gy;
      sim.duo.keeperLocked = true;
      var diveState = lane < 0 ? 'diveL' : lane > 0 ? 'diveR' : (gy >= 0.48 ? 'jump' : 'idle');
      if (sim.phase === 'aim') {
        sim.keeper.gx = gx * 0.28;
        sim.keeper.gy = 0.35;
        sim.keeper.state = 'idle';
      } else {
        sim.duo.keeperDived = true;
        shotPlan.keeperTargetGx = gx;
        shotPlan.keeperTargetGy = gy;
        shotPlan.keeperDiveState = diveState;
        if (sim.phase === 'flight') {
          sim.keeper.state = diveState;
        }
      }
      return sim.duo;
    }

    function strike(shotOpts) {
      if (sim.phase !== 'aim' || (sim.turnRole !== 'strike' && sim.turnRole !== 'duo')) {
        return { ok: false, speedKmh: 0, style: sim.aim.style, sweetSpot: false };
      }
      var isDuoTurn = sim.mode === 'duo' || sim.turnRole === 'duo';
      var wasCharging = Boolean(sim.aim.charging);
      var ringAtRelease = sim.aim.timingRing;
      if (shotOpts && typeof shotOpts === 'object') {
        var aimPatch = {};
        if (typeof shotOpts.zone === 'number') aimPatch.zone = shotOpts.zone;
        if (typeof shotOpts.gx === 'number') aimPatch.gx = shotOpts.gx;
        if (typeof shotOpts.gy === 'number') aimPatch.gy = shotOpts.gy;
        if (typeof shotOpts.style === 'string') aimPatch.style = shotOpts.style;
        setAim(aimPatch);
        if (typeof shotOpts.timingRing === 'number' && !Number.isNaN(shotOpts.timingRing)) {
          ringAtRelease = clamp(shotOpts.timingRing, 0, 1);
          sim.aim.timingRing = ringAtRelease;
        }
      }

      var style = sim.aim.style;
      if (style === 'super') {
        if (!isDuoTurn && sim.superMeter >= 100) {
          sim.superMeter = 0;
        } else {
          style = 'power';
          sim.aim.style = 'power';
        }
      }

      var explicitSweet = shotOpts && typeof shotOpts === 'object' ? shotOpts.sweetSpot : undefined;
      var sweetSpot = style === 'super'
        ? true
        : explicitSweet === true
          ? true
          : explicitSweet === false
            ? false
            : (wasCharging && ringAtRelease <= 0.28);

      sim.aim.charging = false;
      sim.aim.sweetSpot = sweetSpot;

      var targetGx = sim.aim.gx;
      var targetGy = sim.aim.gy;
      var speedKmh = 104;
      var flightDuration = 0.44;

      if (style === 'super') {
        speedKmh = 148;
        flightDuration = 0.30;
        consecutivePanenkas = 0;
      } else if (style === 'panenka') {
        speedKmh = 62;
        flightDuration = isDuoTurn ? 0.78 : 0.76;
        targetGx = clamp(targetGx * 0.22, -0.22, 0.22);
        targetGy = clamp(Math.max(0.68, targetGy), 0.64, 0.88);
        consecutivePanenkas++;
      } else {
        consecutivePanenkas = 0;
        speedKmh = sweetSpot
          ? Math.round(120 + rng() * 14)
          : Math.round(92 + (1 - ringAtRelease) * 18);
        flightDuration = isDuoTurn ? (sweetSpot ? 0.48 : 0.56) : (sweetSpot ? 0.38 : 0.46);
        // Subtle scatter only on mistimed long holds; sweetSpot is laser-accurate
        if (!sweetSpot && wasCharging && ringAtRelease > 0.65) {
          var spread = (ringAtRelease - 0.65) * 0.14 * (1 - sim.dda.assist * 0.7);
          targetGx = clamp(targetGx + (rng() * 2 - 1) * spread, -1.18, 1.18);
          targetGy = clamp(targetGy + (rng() * 2 - 1) * spread * 0.7, 0.06, 1.18);
        }
      }

      var assisted = applyStrikeDdaAssist(targetGx, targetGy);
      targetGx = assisted.gx;
      targetGy = assisted.gy;

      var kTargetGx = 0;
      var kTargetGy = 0.42;
      var kDiveState = 'idle';

      if (isDuoTurn) {
        // Turn-based 2P: start aiming toward keeper's current lane; P2 can still dive live during runup/flight!
        kTargetGx = sim.duo.keeperGx;
        kTargetGy = sim.duo.keeperGy;
        kDiveState = sim.duo.keeperLane < 0 ? 'diveL' : sim.duo.keeperLane > 0 ? 'diveR' : (kTargetGy >= 0.48 ? 'jump' : 'idle');
        sim.duo.shooterLocked = true;
        sim.duo.revealed = true;
      } else {
        // Plan AI Boss Goalkeeper dive
        var r = currentRoundDef();
        var effSpeed = clamp(r.keeperSpeed * sim.dda.aiScale, 0.35, 1.05);
        if (style === 'panenka') {
          // Diving keeper gets fooled by Panenka unless player spams it repeatedly
          var diveChance = consecutivePanenkas >= 2 ? 0.15 : clamp(0.86 - effSpeed * 0.12, 0.65, 0.92);
          var forceDive = shotOpts && typeof shotOpts === 'object' ? shotOpts.keeperDive : undefined;
          var willDive = typeof forceDive === 'boolean' ? forceDive : (rng() < diveChance);
          if (willDive) {
            var side = sim.aim.gx >= 0 ? (rng() < 0.7 ? 1 : -1) : (rng() < 0.7 ? -1 : 1);
            kTargetGx = side * (0.64 + rng() * 0.18);
            kTargetGy = 0.34 + rng() * 0.25;
            kDiveState = side < 0 ? 'diveL' : 'diveR';
          } else {
            kTargetGx = clamp((rng() * 2 - 1) * 0.14, -0.2, 0.2);
            kTargetGy = 0.72;
            kDiveState = 'jump';
          }
        } else {
          var readProb = clamp(0.26 + effSpeed * 0.44 - (sweetSpot ? 0.14 : 0), 0.20, 0.78);
          var readsSide = rng() < readProb;
          var shotSide = targetGx < -0.22 ? -1 : targetGx > 0.22 ? 1 : 0;
          var diveSide = readsSide ? shotSide : (shotSide === 0 ? (rng() < 0.5 ? -1 : 1) : -shotSide);
          if (diveSide === 0) {
            kTargetGx = clamp(targetGx * 0.5, -0.24, 0.24);
            kTargetGy = clamp(targetGy, 0.28, 0.80);
            kDiveState = targetGy > 0.58 ? 'jump' : 'idle';
          } else {
            var maxReachX = clamp(0.42 + effSpeed * 0.44 - (sweetSpot ? 0.12 : 0), 0.38, 0.88);
            kTargetGx = diveSide * Math.min(Math.abs(targetGx) + 0.05, maxReachX);
            kTargetGy = clamp(targetGy * 0.85 + 0.08, 0.20, 0.82);
            kDiveState = diveSide < 0 ? 'diveL' : 'diveR';
          }
        }
      }

      shotPlan.role = isDuoTurn ? 'duo' : 'strike';
      shotPlan.shooter = isDuoTurn ? sim.duo.shooter : 0;
      shotPlan.targetGx = targetGx;
      shotPlan.targetGy = targetGy;
      shotPlan.style = style;
      shotPlan.speedKmh = speedKmh;
      shotPlan.sweetSpot = sweetSpot;
      shotPlan.flightDuration = flightDuration;
      shotPlan.keeperStartGx = sim.keeper.gx;
      shotPlan.keeperStartGy = sim.keeper.gy;
      shotPlan.keeperTargetGx = kTargetGx;
      shotPlan.keeperTargetGy = kTargetGy;
      shotPlan.keeperDiveState = kDiveState;
      shotPlan.resolved = false;

      sim.shots++;
      sim.phase = 'runup';
      sim.striker.state = 'run';
      sim.striker.progress = 0;
      phaseTimer = 0;
      phaseDuration = isDuoTurn ? 0.30 : RUNUP_DURATION_S;

      return {
        ok: true,
        speedKmh: speedKmh,
        style: style,
        sweetSpot: sweetSpot
      };
    }

    function lockDuoChoice(role, choice) {
      if (sim.mode !== 'duo') return false;
      choice = choice || {};
      var z = clamp(Math.floor(Number(choice.zone) || 0), 0, 5);
      if (role === 'keeper') {
        setDuoKeeper({ zone: z });
        return true;
      }
      if (role === 'shooter' && sim.phase === 'aim') {
        return strike({ zone: z, style: choice.panenka ? 'panenka' : 'power' }).ok;
      }
      return false;
    }

    function launchBallIntoFlight() {
      sim.phase = 'flight';
      phaseTimer = 0;
      phaseDuration = shotPlan.flightDuration;
      sim.striker.state = 'kick';
      sim.striker.progress = 0;

      sim.ball.gx = 0;
      sim.ball.gy = 0.06;
      sim.ball.z = 1.0;
      sim.ball.startGx = 0;
      sim.ball.startGy = 0.06;
      sim.ball.style = shotPlan.style;
      sim.ball.speedKmh = shotPlan.speedKmh;
      sim.ball.spin = clamp(shotPlan.targetGx * 0.8, -1, 1);
      sim.ball.visible = true;
      sim.ball.stuckInGloves = false;
      sim.ball.hitPost = false;

      if (shotPlan.role === 'strike' || shotPlan.role === 'duo') {
        sim.keeper.state = shotPlan.keeperDiveState;
        sim.keeper.diveProgress = 0;
      }

      emit({
        type: 'kick',
        role: shotPlan.role,
        shooter: shotPlan.shooter,
        style: shotPlan.style,
        speedKmh: shotPlan.speedKmh,
        sweetSpot: shotPlan.sweetSpot,
        targetGx: shotPlan.targetGx,
        targetGy: shotPlan.targetGy
      });
    }

    function resolveStrikeOrDuoArrival() {
      shotPlan.resolved = true;
      var gx = shotPlan.targetGx;
      var gy = shotPlan.targetGy;
      var style = shotPlan.style;
      var isDuo = shotPlan.role === 'duo';
      var shooter = shotPlan.shooter;

      sim.ball.z = 0;
      sim.ball.gx = gx;
      sim.ball.gy = gy;

      function pushKickResult(scored) {
        if (shooter === 0) {
          sim.shootout.p1Kicks++;
          if (scored) sim.shootout.p1Goals++;
          sim.shootout.p1History.push(scored ? 'goal' : 'miss');
        } else {
          sim.shootout.p2Kicks++;
          if (scored) sim.shootout.p2Goals++;
          sim.shootout.p2History.push(scored ? 'goal' : 'miss');
        }
      }

      // 1. Out of frame (wide / over)
      if (Math.abs(gx) > 1.09 || gy > 1.09) {
        pushKickResult(false);
        sim.streak = 0;
        sim.keeper.state = 'celebrate';
        sim.striker.state = 'sad';
        shotPlan.reboundVx = gx >= 0 ? 0.6 : -0.6;
        shotPlan.reboundVy = gy > 1.09 ? 0.5 : 0.1;
        shotPlan.reboundVz = -0.3;
        emit({
          type: 'miss',
          role: shotPlan.role,
          shooter: shooter,
          reason: gy > 1.09 ? 'over' : 'wide',
          gx: gx,
          gy: gy,
          label: gy > 1.09 ? 'فوق العارضة!' : 'خارج القائم!'
        });
        sim.phase = 'celebrate';
        phaseTimer = 0;
        phaseDuration = CELEBRATE_MISS_S;
        return;
      }

      // 2. Post or crossbar collision (1.0..1.09)
      var hitSidePost = Math.abs(gx) > 1.0 && Math.abs(gx) <= 1.09;
      var hitCrossbar = gy > 1.0 && gy <= 1.09;
      var postKissIn = false;
      if (hitSidePost || hitCrossbar) {
        sim.ball.hitPost = true;
        var part = hitCrossbar ? 'crossbar' : (gx < 0 ? 'left' : 'right');
        emit({
          type: 'postHit',
          part: part,
          gx: gx,
          gy: gy,
          speedKmh: shotPlan.speedKmh
        });
        // Inner-edge sweet-spot shots can kiss in dramatically
        var innerKiss = shotPlan.sweetSpot &&
          (!hitSidePost || Math.abs(gx) <= 1.03) &&
          (!hitCrossbar || gy <= 1.03);
        if (innerKiss) {
          postKissIn = true;
          gx = clamp(gx, -0.96, 0.96);
          gy = clamp(gy, 0.08, 0.96);
          sim.ball.gx = gx;
          sim.ball.gy = gy;
        } else {
          pushKickResult(false);
          sim.streak = 0;
          sim.keeper.state = 'celebrate';
          sim.striker.state = 'sad';
          shotPlan.reboundVx = hitSidePost ? (gx > 0 ? 0.75 : -0.75) : (gx * 0.25);
          shotPlan.reboundVy = hitCrossbar ? 0.55 : 0.25;
          shotPlan.reboundVz = 0.65;
          emit({
            type: 'miss',
            role: shotPlan.role,
            shooter: shooter,
            reason: 'post',
            gx: gx,
            gy: gy,
            label: hitCrossbar ? 'ارتطمت بالعارضة!' : 'ارتطمت بالقائم!'
          });
          sim.phase = 'celebrate';
          phaseTimer = 0;
          phaseDuration = CELEBRATE_MISS_S;
          return;
        }
      }

      // 3. Goalkeeper save check
      var saved = false;
      var panenkaFooled = false;

      if (style === 'super') {
        saved = false;
      } else if (style === 'panenka') {
        if (Math.abs(sim.keeper.gx) > 0.35) {
          saved = false;
          panenkaFooled = true;
        } else {
          saved = true;
        }
      } else if (isDuo) {
        var shotLane = gx < -0.30 ? -1 : gx > 0.30 ? 1 : 0;
        var duoDist = Math.hypot(gx - sim.keeper.gx, (gy - sim.keeper.gy) * 0.55);
        saved = shotLane === sim.duo.keeperLane && duoDist <= (shotPlan.sweetSpot ? 0.42 : 0.52);
      } else {
        var r = currentRoundDef();
        var effSpeed = clamp(r.keeperSpeed * sim.dda.aiScale, 0.35, 1.05);
        var kDist = Math.hypot(gx - sim.keeper.gx, (gy - sim.keeper.gy) * 1.15);
        var kReach = 0.24 + effSpeed * 0.14 - (shotPlan.sweetSpot ? 0.09 : 0);
        saved = kDist <= kReach;
      }

      if (saved) {
        pushKickResult(false);
        if (isDuo) sim.saves++;
        sim.streak = 0;
        sim.keeper.state = 'celebrate';
        sim.striker.state = 'sad';
        shotPlan.reboundVx = gx >= 0 ? 0.65 : -0.65;
        shotPlan.reboundVy = 0.35;
        shotPlan.reboundVz = 0.55;
        emit({
          type: 'save',
          role: shotPlan.role,
          shooter: shooter,
          goldenCatch: false,
          gx: gx,
          gy: gy,
          speedKmh: shotPlan.speedKmh,
          points: 0,
          score: sim.score,
          streak: 0,
          label: 'تصدّى لها الحارس! 🧤'
        });
        sim.phase = 'celebrate';
        phaseTimer = 0;
        phaseDuration = CELEBRATE_SAVE_S;
        return;
      }

      // 4. GOAL!
      pushKickResult(true);
      sim.goals++;
      if (!isDuo) {
        sim.streak++;
        if (sim.streak > sim.bestStreak) sim.bestStreak = sim.streak;
      }

      var topCorner = Math.abs(gx) >= 0.60 && gy >= 0.62;
      var pts = 0;
      if (!isDuo) {
        var streakBonus = Math.min(sim.streak - 1, 4) * 15;
        pts = 100 +
          (topCorner ? 30 : 0) +
          (shotPlan.sweetSpot ? 25 : 0) +
          (style === 'panenka' ? 45 : 0) +
          (style === 'super' ? 60 : 0) +
          (postKissIn ? 25 : 0) +
          streakBonus;
        sim.score += pts;
        if (style === 'panenka' || style === 'super') {
          sim.coinsCollected += 5;
        }
        if (style !== 'super') {
          addSuperMeter(25 + (shotPlan.sweetSpot ? 10 : 0) + (style === 'panenka' ? 15 : 0));
        }
        checkSurvivalHeal();
      }

      sim.keeper.state = panenkaFooled ? 'dizzy' : 'sad';
      sim.striker.state = 'celebrate';
      sim.netHit.active = true;
      sim.netHit.gx = clamp(gx, -1, 1);
      sim.netHit.gy = clamp(gy, 0.05, 1);
      sim.netHit.strength = style === 'super' ? 1.0 : style === 'panenka' ? 0.45 : clamp(shotPlan.speedKmh / 140, 0.55, 0.95);
      sim.netHit.age = 0;

      var label = 'هدف رائع! ⚽';
      if (style === 'super') label = 'صاعقة في الشباك! ⚡';
      else if (style === 'panenka') label = 'بانينكا ساحرة! 🪶';
      else if (postKissIn) label = 'هدف من القائم! 💥';
      else if (topCorner) label = 'في المقصّ! 🎯';
      else if (shotPlan.sweetSpot) label = 'تسديدة مثالية! ⚡';

      emit({
        type: 'goal',
        role: shotPlan.role,
        shooter: shooter,
        gx: gx,
        gy: gy,
        style: style,
        speedKmh: shotPlan.speedKmh,
        sweetSpot: shotPlan.sweetSpot,
        topCorner: topCorner,
        panenka: style === 'panenka',
        superShot: style === 'super',
        postKiss: postKissIn,
        points: pts,
        score: sim.score,
        streak: sim.streak,
        label: label
      });

      sim.phase = 'celebrate';
      phaseTimer = 0;
      phaseDuration = CELEBRATE_GOAL_S;
    }

    function resolveKeepArrival() {
      shotPlan.resolved = true;
      var gx = shotPlan.targetGx;
      var gy = shotPlan.targetGy;
      sim.ball.z = 0;
      sim.ball.gx = gx;
      sim.ball.gy = gy;

      var dist = Math.hypot(gx - sim.gloves.gx, (gy - sim.gloves.gy) * 1.15);
      var reachR = 0.34 + sim.dda.assist * 0.10 + (sim.gloves.parryTimer > 0 ? 0.09 : 0);

      if (dist <= reachR) {
        var goldenCatch = sim.gloves.parryTimer > 0 || dist <= 0.16;
        sim.saves++;
        sim.streak++;
        if (sim.streak > sim.bestStreak) sim.bestStreak = sim.streak;
        sim.gloves.catchFlash = 1.0;
        sim.striker.state = 'sad';
        sim.shootout.p2Kicks++;
        sim.shootout.p2History.push('miss');

        var pts = goldenCatch ? 140 : 100;
        var bonusCoins = goldenCatch ? 8 : 0;
        sim.score += pts;
        if (goldenCatch) {
          sim.goldenCatches++;
          sim.coinsCollected += bonusCoins;
          sim.ball.stuckInGloves = true;
          addSuperMeter(45);
        } else {
          sim.ball.stuckInGloves = false;
          shotPlan.reboundVx = gx >= sim.gloves.gx ? 0.85 : -0.85;
          shotPlan.reboundVy = 0.45;
          shotPlan.reboundVz = 0.65;
          addSuperMeter(30);
        }

        checkSurvivalHeal();

        emit({
          type: 'save',
          role: 'keep',
          shooter: 1,
          goldenCatch: goldenCatch,
          gx: gx,
          gy: gy,
          speedKmh: shotPlan.speedKmh,
          points: pts,
          coins: bonusCoins,
          score: sim.score,
          streak: sim.streak,
          label: goldenCatch ? 'التقاط ذهبي! ✨🧤' : 'تصدّي بطولي! 🧤'
        });

        sim.phase = 'celebrate';
        phaseTimer = 0;
        phaseDuration = CELEBRATE_SAVE_S;
        return;
      }

      // Rival scores past the player's gloves
      sim.streak = 0;
      sim.striker.state = 'celebrate';
      sim.shootout.p2Goals++;
      sim.shootout.p2Kicks++;
      sim.shootout.p2History.push('goal');

      sim.netHit.active = true;
      sim.netHit.gx = clamp(gx, -1, 1);
      sim.netHit.gy = clamp(gy, 0.05, 1);
      sim.netHit.strength = shotPlan.style === 'panenka' ? 0.5 : 0.85;
      sim.netHit.age = 0;

      if (sim.mode === 'endless') {
        sim.lives = Math.max(0, sim.lives - 1);
      }

      emit({
        type: 'goal',
        role: 'keep',
        shooter: 1,
        gx: gx,
        gy: gy,
        style: shotPlan.style,
        speedKmh: shotPlan.speedKmh,
        sweetSpot: false,
        points: 0,
        score: sim.score,
        streak: 0,
        label: 'هدف للمنافس!'
      });

      sim.phase = 'celebrate';
      phaseTimer = 0;
      phaseDuration = CELEBRATE_GOAL_S;
    }

    function evaluateShootoutResolution() {
      var sh = sim.shootout;
      var maxReg = sh.maxRegulation || MAX_REGULATION;
      var inRegulation = !sh.suddenDeath && sh.p1Kicks <= maxReg && sh.p2Kicks <= maxReg;

      if (inRegulation) {
        var p1Rem = Math.max(0, maxReg - sh.p1Kicks);
        var p2Rem = Math.max(0, maxReg - sh.p2Kicks);
        if (sh.p1Goals > sh.p2Goals + p2Rem) {
          sh.winner = 0;
          sh.clinched = sh.p1Kicks < maxReg || sh.p2Kicks < maxReg;
          return true;
        }
        if (sh.p2Goals > sh.p1Goals + p1Rem) {
          sh.winner = 1;
          sh.clinched = sh.p1Kicks < maxReg || sh.p2Kicks < maxReg;
          return true;
        }
        if (sh.p1Kicks === maxReg && sh.p2Kicks === maxReg && sh.p1Goals === sh.p2Goals) {
          sh.suddenDeath = true;
        }
        return false;
      }

      // Sudden Death: equal kicks required before declaring winner
      if (sh.p1Kicks === sh.p2Kicks) {
        if (sh.p1Goals !== sh.p2Goals) {
          sh.winner = sh.p1Goals > sh.p2Goals ? 0 : 1;
          return true;
        }
        if (sh.p1Kicks >= MAX_SUDDEN_DEATH_PAIRS) {
          // Clean deterministic tiebreaker cap at pair 12
          sh.winner = 0;
          return true;
        }
      }
      return false;
    }

    function finishMatch() {
      sim.phase = 'over';
      var stars = 0;
      var outcome = 'end';
      var coinsEarned = 0;

      if (sim.mode === 'cup') {
        var won = sim.shootout.winner === 0;
        outcome = won ? 'win' : 'lose';
        stars = won ? Math.max(1, computeCupStars(sim.score, sim.starThresholds)) : 0;
        coinsEarned = sim.goals * 8 + sim.saves * 8 + stars * 12 + Math.floor(sim.score / 120) + sim.coinsCollected;
      } else if (sim.mode === 'endless') {
        outcome = 'end';
        stars = 0;
        coinsEarned = sim.goals * 6 + sim.saves * 8 + sim.bestStreak * 4 + Math.floor(sim.score / 150) + sim.coinsCollected;
      } else {
        outcome = 'end';
        stars = 0;
        coinsEarned = Math.max(10, (sim.shootout.p1Goals + sim.shootout.p2Goals) * 4 + sim.saves * 4);
      }

      emit({
        type: 'roundEnd',
        outcome: outcome,
        stars: stars,
        coinsEarned: coinsEarned,
        score: sim.score,
        goals: sim.goals,
        saves: sim.saves,
        goldenCatches: sim.goldenCatches,
        bestStreak: sim.bestStreak,
        p1Goals: sim.shootout.p1Goals,
        p2Goals: sim.shootout.p2Goals,
        winner: sim.shootout.winner,
        clinched: sim.shootout.clinched,
        suddenDeath: sim.shootout.suddenDeath,
        roundIndex: sim.roundIndex,
        roundId: sim.roundId
      });
    }

    function advanceAfterCelebrate() {
      if (sim.mode === 'cup') {
        if (evaluateShootoutResolution()) {
          finishMatch();
          return;
        }
        if (sim.turnRole === 'strike') {
          setupKeepTurn();
        } else {
          setupStrikeTurn();
        }
        return;
      }

      if (sim.mode === 'endless') {
        if (sim.lives <= 0) {
          finishMatch();
          return;
        }
        survivalTurnIndex++;
        if (sim.turnRole === 'strike') {
          setupKeepTurn();
        } else {
          setupStrikeTurn();
        }
        return;
      }

      if (sim.mode === 'duo') {
        if (evaluateShootoutResolution()) {
          finishMatch();
          return;
        }
        sim.duo.shooter = 1 - sim.duo.shooter;
        sim.duo.keeper = 1 - sim.duo.shooter;
        setupDuoTurn();
      }
    }

    function step(dt) {
      var clampedDt = clamp(Number(dt) || 0, 0, 0.1);
      if (clampedDt <= 0 || sim.phase === 'over') return getState();

      sim.time += clampedDt;
      if (sim.netHit.active) {
        sim.netHit.age += clampedDt;
      }
      if (sim.gloves.parryTimer > 0) {
        sim.gloves.parryTimer = Math.max(0, sim.gloves.parryTimer - clampedDt);
      }
      if (parryCooldown > 0) {
        parryCooldown = Math.max(0, parryCooldown - clampedDt);
      }
      if (sim.gloves.catchFlash > 0) {
        sim.gloves.catchFlash = Math.max(0, sim.gloves.catchFlash - clampedDt * 2.8);
      }
      if (sim.striker.feintFlash > 0) {
        sim.striker.feintFlash = Math.max(0, sim.striker.feintFlash - clampedDt * 3.0);
      }

      // Smooth 180-degree camera flip animation between Striker (0) and Keeper (1) views
      var flipTarget = sim.turnRole === 'keep' ? 1 : 0;
      if (sim.flipAnim !== flipTarget) {
        var stepFlip = clampedDt * 2.85;
        if (sim.flipAnim < flipTarget) sim.flipAnim = Math.min(flipTarget, sim.flipAnim + stepFlip);
        else sim.flipAnim = Math.max(flipTarget, sim.flipAnim - stepFlip);
      }

      if (sim.phase === 'aim') {
        if (sim.aim.charging) {
          chargeClock += clampedDt;
          var cyc = (chargeClock % TIMING_CYCLE_S) / TIMING_CYCLE_S;
          sim.aim.timingRing = cyc <= 0.5 ? 1 - cyc * 2 : (cyc - 0.5) * 2;
          sim.aim.sweetSpot = sim.aim.timingRing <= 0.28;
        } else {
          sim.aim.timingRing = 1.0;
          sim.aim.sweetSpot = false;
        }
        return getState();
      }

      if (sim.phase === 'duoPick') {
        if ((sim.duo.shooterLocked || sim.duo.keeperLocked) && !(sim.duo.shooterLocked && sim.duo.keeperLocked)) {
          sim.duo.timer = Math.max(0, sim.duo.timer - clampedDt);
          if (sim.duo.timer <= 0) {
            revealAndLaunchDuo();
          }
        }
        return getState();
      }

      if (sim.phase === 'ready') {
        phaseTimer += clampedDt;
        if (phaseTimer >= phaseDuration) {
          var r = currentRoundDef();
          sim.phase = 'telegraph';
          phaseTimer = 0;
          phaseDuration = clamp(
            0.72 + (r.tellLead - 0.27) * 0.85 + sim.dda.assist * 0.12 - (sim.dda.aiScale - 1) * 0.15,
            0.72,
            1.05
          );
          sim.telegraph.active = true;
          sim.telegraph.progress = 0;
          sim.telegraph.radius = 1.0;
          sim.striker.state = 'run';
          sim.striker.progress = 0;
        }
        return getState();
      }

      if (sim.phase === 'telegraph') {
        phaseTimer += clampedDt;
        var tp = clamp(phaseTimer / Math.max(0.01, phaseDuration), 0, 1);
        sim.telegraph.progress = tp;
        sim.telegraph.radius = lerp(1.0, 0.18, tp);
        sim.striker.progress = tp;

        if (sim.telegraph.feinting && !sim.telegraph.feintSwitched && tp >= 0.62) {
          sim.telegraph.feintSwitched = true;
          sim.telegraph.shownGx = shotPlan.targetGx;
          sim.telegraph.shownGy = shotPlan.targetGy;
          sim.striker.feintFlash = 1.0;
          emit({
            type: 'feint',
            gx: shotPlan.targetGx,
            gy: shotPlan.targetGy,
            fromGx: shotPlan.fakeGx,
            fromGy: shotPlan.fakeGy
          });
        }

        if (phaseTimer >= phaseDuration) {
          sim.telegraph.active = false;
          launchBallIntoFlight();
        }
        return getState();
      }

      if (sim.phase === 'runup') {
        phaseTimer += clampedDt;
        sim.striker.progress = clamp(phaseTimer / Math.max(0.01, phaseDuration), 0, 1);
        if (phaseTimer >= phaseDuration) {
          launchBallIntoFlight();
        }
        return getState();
      }

      if (sim.phase === 'flight') {
        phaseTimer += clampedDt;
        var fp = clamp(phaseTimer / Math.max(0.01, phaseDuration), 0, 1);
        sim.striker.progress = clamp(phaseTimer / 0.22, 0, 1);

        var arcLift = shotPlan.style === 'panenka' ? 0.36 : shotPlan.style === 'super' ? 0.05 : 0.12;
        sim.ball.z = 1 - fp;
        sim.ball.gx = lerp(sim.ball.startGx, shotPlan.targetGx, fp);
        sim.ball.gy = lerp(sim.ball.startGy, shotPlan.targetGy, fp) + Math.sin(fp * Math.PI) * arcLift;

        if (shotPlan.role === 'strike' || shotPlan.role === 'duo') {
          var diveEase = 1 - Math.pow(1 - fp, 2);
          sim.keeper.diveProgress = fp;
          sim.keeper.gx = lerp(shotPlan.keeperStartGx, shotPlan.keeperTargetGx, diveEase);
          sim.keeper.gy = lerp(shotPlan.keeperStartGy, shotPlan.keeperTargetGy, diveEase);
        }

        if (fp >= 1 && !shotPlan.resolved) {
          if (shotPlan.role === 'keep') {
            resolveKeepArrival();
          } else {
            resolveStrikeOrDuoArrival();
          }
        }
        return getState();
      }

      if (sim.phase === 'celebrate') {
        phaseTimer += clampedDt;
        var cp = clamp(phaseTimer / Math.max(0.01, phaseDuration), 0, 1);
        if (sim.ball.stuckInGloves) {
          sim.ball.gx = sim.gloves.gx;
          sim.ball.gy = sim.gloves.gy;
          sim.ball.z = 0;
        } else if (sim.netHit.active) {
          sim.ball.z = lerp(0, -0.18, Math.min(1, cp * 2.4));
          sim.ball.gy = Math.max(0.06, sim.ball.gy - clampedDt * 0.55);
        } else {
          sim.ball.gx += shotPlan.reboundVx * clampedDt;
          sim.ball.gy = Math.max(0.06, sim.ball.gy + shotPlan.reboundVy * clampedDt);
          shotPlan.reboundVy -= 1.8 * clampedDt;
          sim.ball.z = clamp(sim.ball.z + shotPlan.reboundVz * clampedDt, -0.18, 1.0);
        }

        if (phaseTimer >= phaseDuration) {
          advanceAfterCelebrate();
        }
      }

      return getState();
    }

    function drainEvents() {
      var out = events.slice();
      events.length = 0;
      return out;
    }

    function getState() {
      var stars = sim.mode === 'cup'
        ? (sim.phase === 'over'
          ? (sim.shootout.winner === 0 ? Math.max(1, computeCupStars(sim.score, sim.starThresholds)) : 0)
          : computeCupStars(sim.score, sim.starThresholds))
        : 0;

      return {
        mode: sim.mode,
        roundId: sim.roundId,
        roundIndex: sim.roundIndex,
        stageLabel: sim.stageLabel,
        teamName: sim.teamName,
        mascot: sim.mascot,
        theme: sim.theme,
        turnRole: sim.turnRole,
        phase: sim.phase,
        time: sim.time,
        flipAnim: sim.flipAnim,
        score: sim.score,
        streak: sim.streak,
        bestStreak: sim.bestStreak,
        superMeter: sim.superMeter,
        lives: sim.lives,
        maxLives: sim.maxLives,
        stars: stars,
        starThresholds: sim.starThresholds.slice(),
        shots: sim.shots,
        goals: sim.goals,
        saves: sim.saves,
        goldenCatches: sim.goldenCatches,
        coinsCollected: sim.coinsCollected,
        shootout: {
          p1Goals: sim.shootout.p1Goals,
          p2Goals: sim.shootout.p2Goals,
          p1Kicks: sim.shootout.p1Kicks,
          p2Kicks: sim.shootout.p2Kicks,
          maxRegulation: sim.shootout.maxRegulation,
          suddenDeath: sim.shootout.suddenDeath,
          clinched: sim.shootout.clinched,
          p1History: sim.shootout.p1History.slice(),
          p2History: sim.shootout.p2History.slice(),
          winner: sim.shootout.winner
        },
        aim: {
          gx: sim.aim.gx,
          gy: sim.aim.gy,
          zone: sim.aim.zone,
          style: sim.aim.style,
          timingRing: sim.aim.timingRing,
          charging: sim.aim.charging,
          sweetSpot: sim.aim.sweetSpot
        },
        gloves: {
          gx: sim.gloves.gx,
          gy: sim.gloves.gy,
          zone: sim.gloves.zone,
          parryTimer: sim.gloves.parryTimer,
          catchFlash: sim.gloves.catchFlash
        },
        telegraph: {
          active: sim.telegraph.active,
          shownGx: sim.telegraph.shownGx,
          shownGy: sim.telegraph.shownGy,
          feinting: sim.telegraph.feinting,
          feintSwitched: sim.telegraph.feintSwitched,
          isPanenka: sim.telegraph.isPanenka,
          progress: sim.telegraph.progress,
          radius: sim.telegraph.radius
        },
        ball: {
          gx: sim.ball.gx,
          gy: sim.ball.gy,
          z: sim.ball.z,
          startGx: sim.ball.startGx,
          startGy: sim.ball.startGy,
          spin: sim.ball.spin,
          style: sim.ball.style,
          speedKmh: sim.ball.speedKmh,
          visible: sim.ball.visible,
          stuckInGloves: sim.ball.stuckInGloves,
          hitPost: sim.ball.hitPost
        },
        keeper: {
          gx: sim.keeper.gx,
          gy: sim.keeper.gy,
          state: sim.keeper.state,
          diveProgress: sim.keeper.diveProgress,
          mascot: sim.keeper.mascot
        },
        striker: {
          progress: sim.striker.progress,
          state: sim.striker.state,
          feintFlash: sim.striker.feintFlash,
          mascot: sim.striker.mascot
        },
        netHit: {
          active: sim.netHit.active,
          gx: sim.netHit.gx,
          gy: sim.netHit.gy,
          strength: sim.netHit.strength,
          age: sim.netHit.age
        },
        duo: {
          active: sim.duo.active,
          shooter: sim.duo.shooter,
          keeper: sim.duo.keeper,
          keeperLane: sim.duo.keeperLane,
          keeperGx: sim.duo.keeperGx,
          keeperGy: sim.duo.keeperGy,
          keeperDived: sim.duo.keeperDived,
          shooterLocked: sim.duo.shooterLocked,
          keeperLocked: sim.duo.keeperLocked,
          timer: sim.duo.timer,
          revealed: sim.duo.revealed
        }
      };
    }

    // Initialize clean default stage so title screen has valid live state
    startCup(0);
    events.length = 0;

    return {
      startCup: startCup,
      startSurvival: startSurvival,
      startEndless: startSurvival,
      startDuo: startDuo,
      setAim: setAim,
      strike: strike,
      setGloves: setGloves,
      parry: parry,
      setDuoKeeper: setDuoKeeper,
      lockDuoChoice: lockDuoChoice,
      step: step,
      drainEvents: drainEvents,
      getState: getState
    };
  }

  var PenaltyCupEngine = {
    ZONES: ZONES,
    ROUNDS: ROUNDS,
    GLOVE_SKINS: GLOVE_SKINS,
    zoneToCoord: zoneToCoord,
    coordToZone: coordToZone,
    clamp: clamp,
    lerp: lerp,
    create: create
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PenaltyCupEngine;
  if (typeof globalThis !== 'undefined') globalThis.PenaltyCupEngine = PenaltyCupEngine;
  if (root) root.PenaltyCupEngine = PenaltyCupEngine;
})(typeof window !== 'undefined' ? window : globalThis);

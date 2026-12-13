/* Crab Volley (طائرة السلطعون) — 1-Button Beach Bounce pure deterministic engine.
 * Zero DOM, zero Kit, zero Math.random, zero storage. Runs identically in browser and Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CV = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var FLOOR_Y = 616, CEIL_Y = 62;
  var LEFT_WALL = 34, RIGHT_WALL = W - 34;
  var NET_X = W * 0.5, NET_W = 20, NET_H = 190, NET_TOP = FLOOR_Y - NET_H;
  var CRAB_R = 48;
  var CRAB_SPEED = 540;
  var CRAB_GRAV = 1600;
  var CRAB_JUMP_VEL = 815;
  var MATCH_TIME = 50, WIN_POINTS = 5;
  var SAVE_VERSION = 2;

  // Beach Rally Twists triggered every 2 total points!
  var TWISTS = [
    { id: 'normal', name: 'كرة الشاطئ العملاقة 🏖️', icon: '🏖️', color: '#ff9f1c', twist: false },
    { id: 'giant_ball', name: 'الكرة الخارقة 🎈', icon: '🎈', color: '#ff5e8e', twist: true },
    { id: 'bubble_float', name: 'فقاعة الماء العائمة 🫧', icon: '🫧', color: '#45d4ff', twist: true },
    { id: 'golden_x2', name: 'اللؤلؤة الذهبية ×2 ⭐', icon: '⭐', color: '#ffd23f', twist: true },
    { id: 'starfish_bounce', name: 'نجم البحر النطّاط 🌟', icon: '🌟', color: '#ff7b29', twist: true }
  ];
  var ACTIVE_TWISTS = TWISTS.filter(function (t) { return t.twist; });

  // 5 Sea-Creature Rivals scaled by DDA: Rival #1 is human-like & sluggish (speed=210, react=0.55s, predict=0)!
  var RIVALS = [
    { id: 'mini_crab', name: 'السلطعون الصغير', color: '#ff8547', light: '#ffc299', accent: '#ffe066', speed: 210, react: 0.55, spike: 0.08, aim: 0.30, predict: 0.0 },
    { id: 'octopus', name: 'الأخطبوط النطّاط', color: '#9b5de5', light: '#d0a9ff', accent: '#ff70a6', speed: 275, react: 0.38, spike: 0.22, aim: 0.50, predict: 0.35 },
    { id: 'turtle', name: 'السلحفاة السريعة', color: '#2ec4b6', light: '#8ef0e5', accent: '#ffd23f', speed: 350, react: 0.26, spike: 0.38, aim: 0.68, predict: 0.65 },
    { id: 'shark', name: 'القرش الضاحك', color: '#3a86ff', light: '#99c2ff', accent: '#ff595e', speed: 425, react: 0.16, spike: 0.54, aim: 0.82, predict: 0.85 },
    { id: 'coral_king', name: 'ملك المرجان', color: '#e63946', light: '#ff9aa2', accent: '#ffd23f', speed: 495, react: 0.10, spike: 0.72, aim: 0.92, predict: 1.0 }
  ];

  // 6 Unlockable Beach Shell & Shades Shop Styles
  var SHOP_ITEMS = [
    { id: 'red_shell', name: 'الصدفة الحمراء', icon: '🦀', cost: 0 },
    { id: 'shades', name: 'نظارة الشمس', icon: '🕶️', cost: 25 },
    { id: 'pirate', name: 'قبعة القرصان', icon: '🏴‍☠️', cost: 50 },
    { id: 'coral_crown', name: 'تاج المرجان', icon: '🪸', cost: 85 },
    { id: 'space_helmet', name: 'خوذة الفضاء', icon: '🧑‍🚀', cost: 130 },
    { id: 'golden_crab', name: 'السلطعون الذهبي', icon: '👑', cost: 190 }
  ];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function twistById(id) {
    for (var i = 0; i < TWISTS.length; i++) if (TWISTS[i].id === id) return TWISTS[i];
    return TWISTS[0];
  }

  function rivalForDda(dda) {
    var idx = clamp(Math.floor(clamp(dda, 0, 0.9999) * RIVALS.length), 0, RIVALS.length - 1);
    return RIVALS[idx];
  }

  function nextRng(w) {
    w.rng = (w.rng + 0x6D2B79F5) >>> 0;
    var t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Large forgiving bouncy beach ball by default!
  function twistParams(twistId) {
    var p = {
      ballR: 44,
      ballGrav: 560,
      ballDrag: 0.996,
      rest: 0.92,
      points: 1,
      kind: 'beach',
      drift: 0,
      spinKick: 0,
      golden: false
    };
    if (twistId === 'giant_ball') {
      p.ballR = 58;
      p.ballGrav = 470;
      p.ballDrag = 0.995;
      p.rest = 0.96;
      p.kind = 'giant';
    } else if (twistId === 'bubble_float') {
      p.ballR = 46;
      p.ballGrav = 320;
      p.ballDrag = 0.991;
      p.rest = 0.92;
      p.kind = 'bubble';
      p.drift = 85;
    } else if (twistId === 'golden_x2') {
      p.ballR = 44;
      p.ballGrav = 550;
      p.points = 2;
      p.kind = 'pearl';
      p.golden = true;
    } else if (twistId === 'starfish_bounce') {
      p.ballR = 46;
      p.ballGrav = 540;
      p.rest = 1.04;
      p.kind = 'starfish';
      p.spinKick = 120;
    }
    return p;
  }

  function courtBounds(side) {
    if (side === 0) return { minX: LEFT_WALL + CRAB_R, maxX: NET_X - NET_W * 0.5 - CRAB_R - 4 };
    return { minX: NET_X + NET_W * 0.5 + CRAB_R + 4, maxX: RIGHT_WALL - CRAB_R };
  }

  function makeCrab(side, style, rivalId) {
    return {
      side: side,
      x: side === 0 ? 320 : W - 320,
      y: FLOOR_Y - CRAB_R,
      vx: 0, vy: 0, r: CRAB_R,
      facing: side === 0 ? 1 : -1,
      grounded: true, coyote: 0, jumpBuf: 0,
      spikeT: 0, spikeCd: 0, diveT: 0,
      walkPhase: side === 0 ? 0 : Math.PI,
      squashX: 1, squashY: 1,
      style: style || 0,
      rivalId: rivalId || 'crab_p2',
      expr: 'happy', exprT: 0,
      hits: 0, spikes: 0
    };
  }

  function predictLandingX(ball, params) {
    var g = params.ballGrav;
    var targetY = FLOOR_Y - ball.r;
    var dy = Math.max(0, targetY - ball.y);
    var vy = ball.vy;
    var disc = vy * vy + 2 * g * dy;
    var t = disc > 0 ? (-vy + Math.sqrt(disc)) / g : 0;
    if (t < 0) t = 0;
    var effT = t * (1 - Math.min(0.25, t * 0.06));
    var lx = ball.x + ball.vx * effT;
    var minX = LEFT_WALL + ball.r, maxX = RIGHT_WALL - ball.r;
    for (var b = 0; b < 2; b++) {
      if (lx < minX) lx = minX + (minX - lx) * 0.85;
      else if (lx > maxX) lx = maxX - (lx - maxX) * 0.85;
    }
    return clamp(lx, minX, maxX);
  }

  function makeBall(w, serverSide, params) {
    var startX = serverSide === 0 ? 320 : W - 320;
    var ball = {
      x: startX, y: 240,
      vx: serverSide === 0 ? 18 : -18,
      vy: -50,
      r: params.ballR,
      kind: params.kind,
      golden: params.golden || w.suddenDeath,
      rot: 0, vrot: (serverSide === 0 ? 1 : -1) * 2.0,
      hitCd: 0, lastHit: -1, prevSide: serverSide,
      spiked: false, squashX: 1, squashY: 1,
      landX: startX, trail: []
    };
    ball.landX = predictLandingX(ball, params);
    return ball;
  }

  function setupServe(w, twistId, serverSide) {
    w.twist = twistId;
    w.params = twistParams(twistId);
    w.serveNum++;
    w.server = serverSide;
    w.rally = 0;
    for (var i = 0; i < 2; i++) {
      var old = w.crabs[i];
      var c = makeCrab(i, old ? old.style : (i === 0 ? w.p1Style : 0), old ? old.rivalId : (i === 1 ? w.rival.id : 'p1'));
      if (old) { c.hits = old.hits; c.spikes = old.spikes; }
      w.crabs[i] = c;
    }
    w.ball = makeBall(w, serverSide, w.params);
    w.botTimer = [0.22, w.rival.react];
    w.botTargetX = [320, W - 320];
    w.botWantJump = [false, false];
    w.botWantSpike = [false, false];
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed != null ? opts.seed : 2026) >>> 0;
    var dda = clamp(opts.dda != null ? opts.dda : 0.12, 0, 1);
    var p1Style = clamp((opts.style != null ? opts.style : 0) | 0, 0, SHOP_ITEMS.length - 1);
    var duo = !!opts.duo;
    var rival = duo
      ? { id: 'crab_p2', name: 'اللاعب 2', color: '#00b4d8', light: '#90e0ef', accent: '#ffd23f', speed: CRAB_SPEED, react: 0.1, spike: 0.5, aim: 0.85, predict: 1 }
      : rivalForDda(dda);
    var initTwist = opts.twist || 'normal';
    var waitStart = opts.waitStart === true;
    var w = {
      seed: seed, rng: seed || 1,
      duo: duo, demo: !!opts.demo, dda: dda, rival: rival,
      phase: waitStart ? 'ready' : 'play', // 'ready' | 'play' | 'point' | 'over'
      time: 0, animTime: 0,
      timeLeft: opts.matchTime || MATCH_TIME,
      points: [0, 0],
      winPoints: opts.winPoints || WIN_POINTS,
      serveNum: 0, server: 0,
      twist: initTwist, nextTwist: initTwist,
      twistStage: 0, twistBannerT: 0,
      pointTimer: 0, lastScorer: -1, lastPointVal: 1,
      suddenDeath: false, over: false, winner: -1,
      rally: 0, bestRally: 0, actions: 0,
      p1Style: p1Style, crabs: [], ball: null,
      params: twistParams(initTwist),
      netWobble: 0, netWobbleVel: 0,
      botTimer: [0.2, rival.react],
      botTargetX: [320, W - 320],
      botWantJump: [false, false],
      botWantSpike: [false, false],
      prevJump: [false, false], prevSpike: [false, false],
      prevMove: [0, 0], moveActT: [0, 0],
      result: null
    };
    setupServe(w, initTwist, 0);
    return w;
  }

  function pickNextTwist(w) {
    if (w.suddenDeath) return 'golden_x2';
    var total = w.points[0] + w.points[1];
    var stage = Math.floor(total / 2);
    if (stage > w.twistStage && total >= 2) {
      w.twistStage = stage;
      var pool = ACTIVE_TWISTS.filter(function (t) { return t.id !== w.twist; });
      return pool[Math.floor(nextRng(w) * pool.length)].id;
    }
    if (w.twist === 'golden_x2') return 'normal';
    return w.twist;
  }

  // Unified 1-Button Jump-Spike Slam! Grounded = jumps high WITH snapping claws; airborne = claw snap + air hang!
  function triggerJumpSpike(w, crab, moveDir, evs, jumpOnly) {
    var jumped = false;
    if (crab.grounded || crab.coyote > 0) {
      crab.grounded = false;
      crab.coyote = 0;
      crab.jumpBuf = 0;
      crab.vy = -CRAB_JUMP_VEL;
      crab.squashX = 0.78;
      crab.squashY = 1.28;
      crab.expr = 'focus';
      crab.exprT = 0.36;
      evs.push({ type: 'jump', side: crab.side, x: crab.x, y: FLOOR_Y });
      jumped = true;
    }
    if (!jumpOnly && crab.spikeCd <= 0) {
      crab.spikeT = jumped ? 0.42 : 0.28;
      crab.spikeCd = 0.30;
      crab.expr = 'wow';
      crab.exprT = 0.36;
      if (!jumped) {
        crab.vy = Math.min(crab.vy, -150);
        crab.squashX = 1.24;
        crab.squashY = 0.80;
      }
      evs.push({ type: 'claw', side: crab.side, air: !jumped, x: crab.x, y: crab.y });
      return true;
    }
    return jumped;
  }

  function decideBot(w, side, dt) {
    w.botTimer[side] -= dt;
    var crab = w.crabs[side], b = w.ball;
    var bounds = courtBounds(side);
    var homeX = side === 0 ? 330 : W - 330;

    if (w.botTimer[side] <= 0) {
      var isSoloAi = !w.duo && !w.demo && side === 1;
      var rival = w.demo ? RIVALS[2] : w.rival;
      var lead = isSoloAi ? (w.points[1] - w.points[0]) : 0;
      var mercy = (isSoloAi && lead >= 2 && w.dda < 0.6) ? 0.22 : 0;
      var effAim = clamp(rival.aim - mercy, 0.22, 0.96);
      var effSpike = clamp(rival.spike - mercy * 0.5, 0.05, 0.82);

      // Human-like tracking: Rival #1 tracks current b.x (predict=0) with sluggish 0.55s reaction & drift!
      var trackX = lerp(b.x, b.landX, rival.predict != null ? rival.predict : 0.5);
      var ballOnMyHalf = side === 0 ? trackX < NET_X + 20 : trackX > NET_X - 20;
      var comingMyWay = side === 0 ? b.vx < -25 : b.vx > 25;

      if (ballOnMyHalf || (comingMyWay && (side === 0 ? b.x < NET_X + 120 : b.x > NET_X - 120))) {
        var idealOffset = side === 0 ? -18 : 18;
        var jitter = (nextRng(w) - 0.5) * lerp(180, 18, effAim);
        w.botTargetX[side] = clamp(trackX + idealOffset + jitter, bounds.minX, bounds.maxX);
      } else {
        w.botTargetX[side] = homeX + (nextRng(w) - 0.5) * 90;
      }

      var dx = Math.abs(b.x - crab.x), dy = crab.y - b.y;
      var nearNet = Math.abs(crab.x - NET_X) < 230;
      w.botWantJump[side] = false;
      w.botWantSpike[side] = false;

      if (ballOnMyHalf && dx < 115 && dy > 40 && dy < 220 && b.vy > -140) {
        if (nextRng(w) < effSpike + 0.15) {
          w.botWantJump[side] = true;
          if (nearNet && nextRng(w) < effSpike) w.botWantSpike[side] = true;
        }
      }

      var react = w.demo ? 0.16 : (rival.react + mercy * 0.16);
      w.botTimer[side] = react * (0.8 + nextRng(w) * 0.45);
    }

    var diff = w.botTargetX[side] - crab.x;
    var move = Math.abs(diff) > 16 ? clamp(diff / 56, -1, 1) : 0;
    var jump = w.botWantJump[side], spike = w.botWantSpike[side];
    w.botWantJump[side] = false; w.botWantSpike[side] = false;
    return { move: move, jump: jump, spike: spike };
  }

  function stepCrab(w, crab, dt, moveDir, maxSpeed, evs) {
    crab.spikeT = Math.max(0, crab.spikeT - dt);
    crab.spikeCd = Math.max(0, crab.spikeCd - dt);
    crab.diveT = Math.max(0, crab.diveT - dt);
    crab.jumpBuf = Math.max(0, crab.jumpBuf - dt);
    if (crab.exprT > 0) { crab.exprT -= dt; if (crab.exprT <= 0) crab.expr = 'happy'; }
    crab.squashX = lerp(crab.squashX, 1, Math.min(1, dt * 11));
    crab.squashY = lerp(crab.squashY, 1, Math.min(1, dt * 11));

    var targetVx = moveDir * maxSpeed;
    var accel = crab.grounded ? 4000 : 2600;
    if (crab.vx < targetVx) crab.vx = Math.min(targetVx, crab.vx + accel * dt);
    else if (crab.vx > targetVx) crab.vx = Math.max(targetVx, crab.vx - accel * dt);

    if (Math.abs(moveDir) > 0.1) {
      crab.facing = moveDir > 0 ? 1 : -1;
      crab.walkPhase += dt * (crab.grounded ? 14 : 6) * Math.abs(moveDir);
    }
    if (crab.grounded) crab.coyote = 0.12;
    else { crab.coyote = Math.max(0, crab.coyote - dt); crab.vy += CRAB_GRAV * dt; }

    crab.x += crab.vx * dt;
    crab.y += crab.vy * dt;

    var floorY = FLOOR_Y - crab.r;
    if (crab.y >= floorY) {
      if (!crab.grounded && crab.vy > 210) {
        crab.squashX = 1.24; crab.squashY = 0.78;
        evs.push({ type: 'land', side: crab.side, x: crab.x, y: FLOOR_Y });
      }
      crab.y = floorY; crab.vy = 0; crab.grounded = true;
    }
    if (crab.y < CEIL_Y + crab.r) { crab.y = CEIL_Y + crab.r; crab.vy = Math.abs(crab.vy) * 0.35; }

    var b = courtBounds(crab.side);
    if (crab.x < b.minX) { crab.x = b.minX; if (crab.vx < 0) crab.vx = 0; }
    if (crab.x > b.maxX) { crab.x = b.maxX; if (crab.vx > 0) crab.vx = 0; }

    if (crab.jumpBuf > 0 && crab.grounded) triggerJumpSpike(w, crab, moveDir, evs, false);
  }

  // Compute an arc guaranteed to clear the net cleanly into opponent's half!
  function aimOverNet(w, crab, ball, moveDir, isSpike) {
    var p = w.params;
    var dir = crab.side === 0 ? 1 : -1;
    var forward = moveDir * dir;
    var air = !crab.grounded;
    var highAir = air && crab.y < NET_TOP + 65;

    var depth = isSpike
      ? (forward > 0.2 ? 430 : (forward < -0.2 ? 220 : 340))
      : (250 + clamp(crab.vx * dir * 0.25, -80, 140));
    var targetX = clamp(NET_X + dir * depth, LEFT_WALL + ball.r + 34, RIGHT_WALL - ball.r - 34);
    var dx = targetX - ball.x;

    var flightT = isSpike
      ? (highAir ? (forward > 0.2 ? 0.62 : 0.74) : 0.92)
      : 1.18;
    if (p.kind === 'bubble') flightT *= 1.28;

    var vx = clamp(dx / flightT, -760, 760);
    if (Math.abs(vx) < 230 || vx * dir <= 0) vx = dir * (isSpike ? 330 : 250);

    var dyFloor = (FLOOR_Y - ball.r) - ball.y;
    var vy = (dyFloor - 0.5 * p.ballGrav * flightT * flightT) / flightT;

    // Guarantee generous clearance above NET_TOP!
    var tNet = (NET_X - ball.x) / vx;
    if (tNet > 0.02 && tNet < flightT) {
      var yAtNet = ball.y + vy * tNet + 0.5 * p.ballGrav * tNet * tNet;
      var maxYAtNet = NET_TOP - ball.r - (isSpike ? 24 : 42);
      if (yAtNet > maxYAtNet) vy -= (yAtNet - maxYAtNet) / tNet;
    }
    var spinBonus = p.spinKick ? ((nextRng(w) - 0.5) * p.spinKick) : 0;
    ball.vx = clamp(vx + spinBonus, -780, 780);
    ball.vy = clamp(vy, -820, isSpike && highAir ? 260 : -360);
  }

  function launchSpike(w, crab, ball, moveDir, evs) {
    var dir = crab.side === 0 ? 1 : -1;
    var air = !crab.grounded;
    var highAir = air && crab.y < NET_TOP + 65;
    aimOverNet(w, crab, ball, moveDir, true);
    ball.vrot = dir * (13 + nextRng(w) * 6);
    ball.hitCd = 0.16;
    ball.lastHit = crab.side;
    ball.spiked = true;
    ball.squashX = 1.36; ball.squashY = 0.68;
    crab.hits++; crab.spikes++;
    w.rally++;
    if (w.rally > w.bestRally) w.bestRally = w.rally;
    evs.push({ type: 'spike', side: crab.side, x: ball.x, y: ball.y, power: highAir ? 1.0 : 0.78, rally: w.rally, golden: ball.golden, air: air });
  }

  function stepBall(w, dt, moveDirs, evs) {
    var b = w.ball, p = w.params;
    b.hitCd = Math.max(0, b.hitCd - dt);
    b.squashX = lerp(b.squashX, 1, Math.min(1, dt * 11));
    b.squashY = lerp(b.squashY, 1, Math.min(1, dt * 11));

    b.vy += p.ballGrav * dt;
    if (p.drift > 0) b.vx += Math.sin(w.animTime * 4.2) * p.drift * dt;
    b.vx *= Math.pow(p.ballDrag, dt * 60);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += b.vrot * dt;

    var spSq = b.vx * b.vx + b.vy * b.vy;
    if (b.spiked || spSq > 150000) {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 8) b.trail.shift();
    } else if (b.trail.length) b.trail.shift();

    if (b.x - b.r < LEFT_WALL) {
      b.x = LEFT_WALL + b.r; b.vx = Math.abs(b.vx) * 0.86;
      b.squashX = 0.78; b.squashY = 1.22;
      evs.push({ type: 'wall', x: LEFT_WALL, y: b.y });
    } else if (b.x + b.r > RIGHT_WALL) {
      b.x = RIGHT_WALL - b.r; b.vx = -Math.abs(b.vx) * 0.86;
      b.squashX = 0.78; b.squashY = 1.22;
      evs.push({ type: 'wall', x: RIGHT_WALL, y: b.y });
    }
    if (b.y - b.r < CEIL_Y) {
      b.y = CEIL_Y + b.r; b.vy = Math.abs(b.vy) * 0.78;
      b.squashX = 1.22; b.squashY = 0.78;
    }

    // Bamboo net collision
    var netHalf = NET_W * 0.5;
    if (b.y + b.r > NET_TOP - 2 && b.x + b.r > NET_X - netHalf && b.x - b.r < NET_X + netHalf) {
      if (b.y < NET_TOP + 10) {
        var tdx = b.x - NET_X, tdy = b.y - NET_TOP;
        var td = Math.sqrt(tdx * tdx + tdy * tdy) || 0.001;
        var minTd = b.r + netHalf + 2;
        if (td < minTd) {
          var tnx = tdx / td, tny = tdy / td;
          b.x = NET_X + tnx * (minTd + 1); b.y = NET_TOP + tny * (minTd + 1);
          var dot = b.vx * tnx + b.vy * tny;
          if (dot < 0) { b.vx -= 1.85 * dot * tnx; b.vy -= 1.85 * dot * tny; }
          if (Math.abs(b.vx) < 95) b.vx = (tdx >= 0 ? 1 : -1) * 125;
          if (b.vy > -130) b.vy = -190;
          w.netWobbleVel += (tdx >= 0 ? -10 : 10);
          b.spiked = false;
          evs.push({ type: 'net', x: NET_X, y: NET_TOP });
        }
      } else {
        if (b.x < NET_X) { b.x = NET_X - netHalf - b.r - 1; b.vx = -Math.max(125, Math.abs(b.vx) * 0.8); w.netWobbleVel += 14; }
        else { b.x = NET_X + netHalf + b.r + 1; b.vx = Math.max(125, Math.abs(b.vx) * 0.8); w.netWobbleVel -= 14; }
        b.spiked = false; b.squashX = 0.76; b.squashY = 1.24;
        evs.push({ type: 'net', x: NET_X, y: b.y });
      }
    }

    // Crab Claw Jump-Spike & Magnetic Auto-Lob contact!
    for (var ci = 0; ci < 2; ci++) {
      var c = w.crabs[ci];
      var dx = b.x - c.x, dy = b.y - c.y;
      var dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
      var spikeReach = c.r * 2.3 + b.r;

      if (c.spikeT > 0.04 && b.hitCd <= 0 && dist < spikeReach) {
        launchSpike(w, c, b, moveDirs[ci], evs);
        continue;
      }

      // Generous forgiving claw contact -> Auto-lob cleanly upward & over the net!
      var catchR = c.r + b.r + (c.side === 0 || w.duo ? 12 : 4);
      if (dist < catchR && !(b.hitCd > 0 && b.lastHit === c.side)) {
        var nx = dx / dist, ny = dy / dist;
        if (dist < c.r + b.r) {
          b.x = c.x + nx * (c.r + b.r + 1.5);
          b.y = c.y + ny * (c.r + b.r + 1.5);
        }
        aimOverNet(w, c, b, moveDirs[ci], false);
        b.vrot = b.vx * 0.022;
        b.spiked = false;
        b.squashX = 1.26; b.squashY = 0.76;
        c.squashX = 1.16; c.squashY = 0.86;
        if (b.hitCd <= 0) {
          b.hitCd = 0.16;
          b.lastHit = c.side;
          c.hits++;
          w.rally++;
          if (w.rally > w.bestRally) w.bestRally = w.rally;
          evs.push({ type: 'hit', side: c.side, x: b.x, y: b.y, rally: w.rally });
        }
      }
    }

    var maxSp = 1080, curSp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (curSp > maxSp) { b.vx = (b.vx / curSp) * maxSp; b.vy = (b.vy / curSp) * maxSp; }

    var curSide = b.x < NET_X ? 0 : 1;
    if (b.prevSide === 1 && curSide === 0 && !w.demo) evs.push({ type: 'cue' });
    b.prevSide = curSide;
    b.landX = predictLandingX(b, p);

    if (b.y + b.r >= FLOOR_Y) {
      b.y = FLOOR_Y - b.r;
      var scoredBy = b.x < NET_X ? 1 : 0;
      var pts = b.golden ? 2 : p.points;
      if (w.suddenDeath) pts = 1;
      w.points[scoredBy] += pts;
      w.lastScorer = scoredBy;
      w.lastPointVal = pts;
      w.crabs[scoredBy].expr = 'cheer'; w.crabs[scoredBy].exprT = 1.1;
      w.crabs[1 - scoredBy].expr = 'dizzy'; w.crabs[1 - scoredBy].exprT = 1.1;

      if (!w.demo && (w.suddenDeath || w.points[0] >= w.winPoints || w.points[1] >= w.winPoints)) {
        evs.push({ type: 'point', scorer: scoredBy, val: pts, golden: b.golden, x: b.x, y: FLOOR_Y, matchWinning: true });
        finishMatch(w, evs);
        return;
      }

      w.phase = 'point';
      w.pointTimer = 1.05;
      var prevTwist = w.twist;
      w.nextTwist = pickNextTwist(w);
      var newTwist = w.nextTwist !== prevTwist && w.nextTwist !== 'normal';
      evs.push({ type: 'point', scorer: scoredBy, val: pts, golden: b.golden, x: b.x, y: FLOOR_Y, nextTwist: w.nextTwist, newTwist: newTwist });
    }
  }

  function finishMatch(w, evs) {
    w.phase = 'over'; w.over = true;
    w.winner = w.points[0] >= w.points[1] ? 0 : 1;
    var won = w.winner === 0;
    var shells = 16 + w.points[0] * 7 + (won ? 24 : 8);
    w.result = {
      won: won, winner: w.winner, points: [w.points[0], w.points[1]], score: w.points[0],
      shells: shells, spikes: w.crabs[0].spikes, bestRally: w.bestRally, duo: w.duo, rivalName: w.rival.name
    };
    evs.push({ type: 'matchEnd', result: w.result });
  }

  function step(w, dt, input) {
    dt = clamp(dt || 0, 0, 0.05);
    input = input || {};
    var evs = [];
    if (w.over) return evs;

    w.animTime += dt;
    w.netWobbleVel += (-w.netWobble * 90 - w.netWobbleVel * 9) * dt;
    w.netWobble = clamp(w.netWobble + w.netWobbleVel * dt, -1.2, 1.2);
    if (w.twistBannerT > 0) w.twistBannerT = Math.max(0, w.twistBannerT - dt);
    w.moveActT[0] = Math.max(0, w.moveActT[0] - dt);
    w.moveActT[1] = Math.max(0, w.moveActT[1] - dt);

    var moveDirs = [0, 0];
    var p1JumpEdge = false, p1SpikeEdge = false, p2JumpEdge = false, p2SpikeEdge = false;
    var anyHumanInput = false;

    if (!w.demo) {
      var p1Move = clamp(input.p1Move || 0, -1, 1);
      if (p1Move === 0 && input.p1TargetX != null) {
        var b0 = courtBounds(0);
        var tx = clamp(input.p1TargetX, b0.minX, b0.maxX);
        var mdx = tx - w.crabs[0].x;
        if (Math.abs(mdx) > 8) p1Move = clamp(mdx / 38, -1, 1);
      }
      moveDirs[0] = p1Move;

      var p1JumpHeld = !!input.p1Jump, p1SpikeHeld = !!input.p1Spike;
      p1JumpEdge = (p1JumpHeld && !w.prevJump[0]) || !!input.p1JumpPress;
      p1SpikeEdge = (p1SpikeHeld && !w.prevSpike[0]) || !!input.p1SpikePress;
      w.prevJump[0] = p1JumpHeld; w.prevSpike[0] = p1SpikeHeld;

      var p1KeyMove = input.p1Move ? (input.p1Move > 0 ? 1 : -1) : 0;
      if (p1KeyMove !== 0 && (w.prevMove[0] !== p1KeyMove || w.moveActT[0] <= 0)) {
        w.actions++; w.moveActT[0] = 0.16; anyHumanInput = true;
      } else if (input.p1MouseMoved && w.moveActT[0] <= 0) {
        w.actions++; w.moveActT[0] = 0.20; anyHumanInput = true;
      }
      w.prevMove[0] = p1KeyMove;
      if (p1JumpEdge) { w.actions++; anyHumanInput = true; }
      if (p1SpikeEdge) { w.actions++; anyHumanInput = true; }

      if (w.duo) {
        var p2Move = clamp(input.p2Move || 0, -1, 1);
        moveDirs[1] = p2Move;
        var p2JumpHeld = !!input.p2Jump, p2SpikeHeld = !!input.p2Spike;
        p2JumpEdge = (p2JumpHeld && !w.prevJump[1]) || !!input.p2JumpPress;
        p2SpikeEdge = (p2SpikeHeld && !w.prevSpike[1]) || !!input.p2SpikePress;
        w.prevJump[1] = p2JumpHeld; w.prevSpike[1] = p2SpikeHeld;
        var p2KeyMove = p2Move > 0 ? 1 : (p2Move < 0 ? -1 : 0);
        if (p2KeyMove !== 0 && (w.prevMove[1] !== p2KeyMove || w.moveActT[1] <= 0)) {
          w.actions++; w.moveActT[1] = 0.16; anyHumanInput = true;
        }
        w.prevMove[1] = p2KeyMove;
        if (p2JumpEdge) { w.actions++; anyHumanInput = true; }
        if (p2SpikeEdge) { w.actions++; anyHumanInput = true; }
      }
    }

    // Zero-Title Live Serve Waiting State: ball hovers gently above P1 until first move or click!
    if (w.phase === 'ready') {
      w.ball.x = w.crabs[0].x;
      w.ball.y = 250 + Math.sin(w.animTime * 4.2) * 14;
      w.ball.rot += dt * 1.4;
      w.ball.landX = w.ball.x;
      if (!anyHumanInput) return evs;
      w.phase = 'play';
      w.ball.vx = 20;
      w.ball.vy = -80;
    }

    if (!w.demo) w.time += dt;

    if (w.phase === 'point') {
      w.pointTimer -= dt;
      if (!w.demo) {
        if (p1JumpEdge || p1SpikeEdge) { w.crabs[0].jumpBuf = 0.14; triggerJumpSpike(w, w.crabs[0], moveDirs[0], evs, false); }
        if (w.duo && (p2JumpEdge || p2SpikeEdge)) { w.crabs[1].jumpBuf = 0.14; triggerJumpSpike(w, w.crabs[1], moveDirs[1], evs, false); }
      }
      stepCrab(w, w.crabs[0], dt, moveDirs[0], CRAB_SPEED, evs);
      stepCrab(w, w.crabs[1], dt, w.duo ? moveDirs[1] : 0, w.duo ? CRAB_SPEED : w.rival.speed, evs);

      if (w.pointTimer <= 0) {
        w.phase = 'play';
        var switchedTwist = w.nextTwist !== w.twist && w.nextTwist !== 'normal';
        setupServe(w, w.nextTwist, w.lastScorer === 0 ? 0 : 1);
        if (switchedTwist) w.twistBannerT = 1.9;
        evs.push({ type: 'serve', twist: w.twist, server: w.server, newTwist: switchedTwist });
        if (!w.demo && w.server === 0) evs.push({ type: 'cue' });
      }
      return evs;
    }

    if (!w.demo && !w.suddenDeath) {
      w.timeLeft = Math.max(0, w.timeLeft - dt);
      if (w.timeLeft <= 0) {
        if (w.points[0] === w.points[1]) {
          w.suddenDeath = true; w.twistBannerT = 2.0;
          setupServe(w, 'golden_x2', 0);
          evs.push({ type: 'suddenDeath' });
          evs.push({ type: 'cue' });
          return evs;
        }
        finishMatch(w, evs);
        return evs;
      }
    }

    if (w.demo && (w.points[0] >= 5 || w.points[1] >= 5)) { w.points[0] = 0; w.points[1] = 0; w.twistStage = 0; }

    if (w.demo) {
      var bot0 = decideBot(w, 0, dt), bot1 = decideBot(w, 1, dt);
      moveDirs[0] = bot0.move; moveDirs[1] = bot1.move;
      if (bot0.jump || bot0.spike) triggerJumpSpike(w, w.crabs[0], moveDirs[0], evs, !bot0.spike);
      if (bot1.jump || bot1.spike) triggerJumpSpike(w, w.crabs[1], moveDirs[1], evs, !bot1.spike);
    } else {
      if (p1JumpEdge || p1SpikeEdge) {
        w.crabs[0].jumpBuf = 0.14;
        triggerJumpSpike(w, w.crabs[0], moveDirs[0], evs, false);
      }
      if (w.duo) {
        if (p2JumpEdge || p2SpikeEdge) {
          w.crabs[1].jumpBuf = 0.14;
          triggerJumpSpike(w, w.crabs[1], moveDirs[1], evs, false);
        }
      } else {
        var ai = decideBot(w, 1, dt);
        moveDirs[1] = ai.move;
        if (ai.jump || ai.spike) triggerJumpSpike(w, w.crabs[1], moveDirs[1], evs, !ai.spike);
      }
    }

    var p1Max = w.demo ? RIVALS[2].speed : CRAB_SPEED;
    var p2Max = w.duo ? CRAB_SPEED : (w.demo ? RIVALS[2].speed : w.rival.speed);
    stepCrab(w, w.crabs[0], dt, moveDirs[0], p1Max, evs);
    stepCrab(w, w.crabs[1], dt, moveDirs[1], p2Max, evs);
    stepBall(w, dt, moveDirs, evs);
    return evs;
  }

  function defaultSave() {
    return { v: SAVE_VERSION, shells: 0, items: [0], style: 0, wins: 0, matches: 0, bestPoints: 0, duoWins: [0, 0] };
  }
  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || (raw.v !== SAVE_VERSION && raw.v !== 1)) return d;
    d.shells = Math.max(0, raw.shells | 0);
    d.wins = Math.max(0, raw.wins | 0);
    d.matches = Math.max(0, raw.matches | 0);
    d.bestPoints = Math.max(0, raw.bestPoints | 0);
    if (Array.isArray(raw.items)) {
      var seen = { 0: true }, out = [0];
      for (var i = 0; i < raw.items.length; i++) {
        var id = raw.items[i] | 0;
        if (id >= 0 && id < SHOP_ITEMS.length && !seen[id]) { seen[id] = true; out.push(id); }
      }
      d.items = out;
    }
    var st = raw.style | 0;
    d.style = d.items.indexOf(st) !== -1 ? st : 0;
    if (Array.isArray(raw.duoWins) && raw.duoWins.length === 2) {
      d.duoWins = [Math.max(0, raw.duoWins[0] | 0), Math.max(0, raw.duoWins[1] | 0)];
    }
    return d;
  }
  function buyItem(save, idx) {
    if (idx < 0 || idx >= SHOP_ITEMS.length) return 'invalid';
    if (save.items.indexOf(idx) !== -1) { save.style = idx; return 'equip'; }
    var cost = SHOP_ITEMS[idx].cost;
    if (save.shells < cost) return 'poor';
    save.shells -= cost; save.items.push(idx); save.style = idx;
    return 'buy';
  }
  function applyResult(save, res) {
    save.matches++;
    if (res.duo) { save.duoWins[res.winner]++; save.shells += 15; }
    else {
      save.shells += res.shells;
      if (res.won) save.wins++;
      if (res.points[0] > save.bestPoints) save.bestPoints = res.points[0];
    }
    return save;
  }

  function publicState(w, screen) {
    return {
      screen: screen,
      phase: screen === 'play' || screen === 'pause' ? w.phase : screen,
      paused: screen === 'pause',
      mode: w.duo ? 'duo' : 'solo',
      time: +w.time.toFixed(3),
      timeLeft: +w.timeLeft.toFixed(2),
      score: w.points[0],
      points: [w.points[0], w.points[1]],
      actions: w.actions,
      twist: w.twist,
      rival: w.rival.id,
      suddenDeath: w.suddenDeath,
      rally: w.rally,
      winner: w.winner,
      crabs: w.crabs.map(function (c) {
        return { x: Math.round(c.x), y: Math.round(c.y), grounded: c.grounded, hits: c.hits, spikes: c.spikes };
      }),
      ball: w.ball ? {
        x: Math.round(w.ball.x), y: Math.round(w.ball.y), landX: Math.round(w.ball.landX),
        kind: w.ball.kind, golden: w.ball.golden, r: w.ball.r
      } : null
    };
  }

  return {
    W: W, H: H, FLOOR_Y: FLOOR_Y, CEIL_Y: CEIL_Y,
    LEFT_WALL: LEFT_WALL, RIGHT_WALL: RIGHT_WALL,
    NET_X: NET_X, NET_W: NET_W, NET_H: NET_H, NET_TOP: NET_TOP,
    CRAB_R: CRAB_R, MATCH_TIME: MATCH_TIME, WIN_POINTS: WIN_POINTS,
    SAVE_VERSION: SAVE_VERSION, TWISTS: TWISTS, ACTIVE_TWISTS: ACTIVE_TWISTS,
    RIVALS: RIVALS, SHOP_ITEMS: SHOP_ITEMS,
    twistById: twistById, rivalForDda: rivalForDda,
    create: create, step: step, setupServe: setupServe,
    loadSave: loadSave, buyItem: buyItem, applyResult: applyResult,
    publicState: publicState
  };
});

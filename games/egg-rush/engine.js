/* Egg Rush (سباق البيض — Sports-Day Obstacle Relay): pure race simulation.
 * No frustrating egg-drop full-stops on steering; instead, keeping the egg centered
 * awards Golden Balance Bonus Coins & speed boost! Crisp 1-hand steering + jump,
 * snappy 25-30s sprints, 1P & 2P local side-by-side relay, and DDA rubber-banding.
 * No Kit, no DOM: game.js passes difficulty in (from Kit.dda) and Node tests load directly. */
(function (root) {
  'use strict';
  var ER = {};
  var M = Math;

  /* ------------------------------------------------------------ constants */
  ER.HALF = 3.5;          // furthest a runner's centre may go from the middle of the track
  ER.TRACK_W = 4.3;       // half width of the running surface
  ER.V_JOG = 11.6;        // brisk base relay jog (m/s)
  ER.V_BALANCE = 13.6;    // Golden Balance centered speed boost
  ER.V_SPRINT = 14.2;     // peak sprint / bonus momentum
  ER.V_TURBO = 18.6;      // turbo speed pad boost
  ER.VX_MAX = 7.4;        // snappy sideways weaving speed
  ER.JUMP_V = 9.0;
  ER.RAMP_V = 11.8;
  ER.GRAVITY = 24;
  ER.COUNTDOWN = 0;       // instant sports-day launch (no waiting countdown!)
  ER.BAL_ZONE = 0.36;     // |e| <= 0.36 earns Golden Balance boost & bonus coins
  ER.BAL_PERIOD = 2.0;    // seconds in Golden Balance per bonus coin
  var K_LEAN = 1.65, K_AX = 0.012, K_TURN = 0.055, RIM_MAX = 0.9;

  /* ------------------------------------------------------------ worlds */
  ER.WORLDS = [
    { name: 'ساحة المدرسة', kinds: ['cone1', 'cones2', 'hurdleFull', 'puddle', 'slalom', 'hurdleHalf', 'ball'] },
    { name: 'المزرعة', kinds: ['critters', 'hurdleFull', 'cone1', 'puddle', 'sprinkler', 'hurdleHalf', 'cones2'] },
    { name: 'الشاطئ', kinds: ['ball', 'critters', 'sprinkler', 'hurdleFull', 'slalom', 'puddle', 'hurdleHalf'] }
  ];
  ER.TRACK_COUNT = 9;
  var LENGTHS = [240, 260, 280, 280, 300, 315, 320, 335, 355];
  ER.trackId = function (i) { return 'w' + (M.floor(i / 3) + 1) + '-' + (i % 3 + 1); };

  /* ------------------------------------------------------------ helpers */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = M.imul(t ^ (t >>> 15), t | 1);
      t ^= t + M.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  ER.rng = rng;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function approach(v, t, d) { return v < t ? M.min(t, v + d) : M.max(t, v - d); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  ER.clamp = clamp;

  /* ------------------------------------------------------------ tracks */
  var cache = [];
  ER.track = function (i) {
    if (cache[i]) return cache[i];
    var world = M.floor(i / 3), local = i % 3, d = i / 8, len = LENGTHS[i];
    var R = rng(1000 + i * 7919);
    var n = len + 1, kap = new Float32Array(n), pieces = [], s = 28, sign = R() < 0.5 ? -1 : 1;
    while (s < len - 38) {
      var straight = lerp(26, 16, d) * (0.7 + R() * 0.5);
      s += straight;
      var bend = lerp(28, 46, R()), k = sign * lerp(0.007, 0.012 + 0.009 * d, R());
      if (s + bend > len - 32) break;
      pieces.push([s, s + bend, k]);
      s += bend; sign = -sign;
    }
    for (var m = 0; m < n; m++) {
      var v = 0;
      for (var p = 0; p < pieces.length; p++) {
        var a = pieces[p][0], b = pieces[p][1];
        if (m > a && m < b) v = pieces[p][2] * clamp(M.min(m - a, b - m) / 10, 0, 1);
      }
      kap[m] = v;
    }
    var px = new Float32Array(n), pz = new Float32Array(n), th = new Float32Array(n);
    for (m = 1; m < n; m++) {
      th[m] = th[m - 1] + (kap[m - 1] + kap[m]) / 2;
      var h = (th[m - 1] + th[m]) / 2;
      px[m] = px[m - 1] + M.sin(h);
      pz[m] = pz[m - 1] - M.cos(h);
    }
    var cps = [0], nc = M.max(3, M.round(len / 64));
    for (var c = 1; c < nc; c++) cps.push(M.round(len * c / nc));
    var kinds = ER.WORLDS[world].kinds.slice(0, M.min(7, 3 + local * 2 + (world > 0 ? 1 : 0)));
    var items = [], last = '', gap = lerp(21, 13.5, d), stepIdx = 0;
    function nearCp(at) { for (var q = 1; q < cps.length; q++) if (M.abs(cps[q] - at) < 7) return true; return false; }
    var script = i === 0 ? [['pad', 1], ['cone1', 0], ['ramp', 2], ['cones2', 1], ['hurdleFull', 0], ['pad', 2]] : [['pad', R() < 0.5 ? 1 : 2]];
    s = 24;
    while (s < len - 24) {
      if (nearCp(s)) { s += 5; continue; }
      var kind, lane = R();
      if (script.length) { var sc = script.shift(); kind = sc[0]; lane = sc[1]; }
      else if (stepIdx % 3 === 2 && last !== 'pad' && last !== 'ramp') { kind = (stepIdx % 6 === 2) ? 'ramp' : 'pad'; }
      else { do { kind = kinds[M.floor(R() * kinds.length)]; } while (kind === last && kinds.length > 1); }
      last = kind;
      stepIdx++;
      s = addPattern(items, kind, s, lane, R, d, len);
      s += gap * (0.82 + R() * 0.32);
    }
    items = items.filter(function (it) { return it.s > 20 && it.s < len - 20; });
    items.sort(function (x, y) { return x.s - y.s; });
    items.forEach(function (it, idx) { it.i = idx; });
    var coins = [];
    for (var c0 = 0; c0 < 4; c0++) coins.push({ s: 10 + c0 * 2.8, x: 0, y: 0.9 });
    items.forEach(function (it) {
      if (it.k === 'ramp') {
        for (var q = 0; q < 5; q++) {
          var cs = it.s + 2.0 + q * 2.1;
          if (cs < len - 12) coins.push({ s: cs, x: it.x, y: 0.9 + M.sin((q + 0.5) / 5 * M.PI) * 2.0 });
        }
      } else if (it.k === 'pad') {
        for (var q2 = 0; q2 < 3; q2++) {
          var cs2 = it.s + 2.8 + q2 * 2.4;
          if (cs2 < len - 12) coins.push({ s: cs2, x: it.x, y: 0.9 });
        }
      }
    });
    var gold = [];
    [0.28, 0.58, 0.85].forEach(function (f) {
      var want = len * f, best = null;
      items.forEach(function (it) {
        if ((it.k === 'hurdle' || it.k === 'ramp') && M.abs(it.s - want) < 34 && (!best || M.abs(it.s - want) < M.abs(best.s - want))) best = it;
      });
      if (best && !gold.some(function (g) { return g.s === best.s; })) {
        gold.push({ s: best.s + (best.k === 'ramp' ? 4 : 0), x: clamp(best.x + (R() - 0.5) * best.hw * 0.6, -2.5, 2.5), need: 0.3 });
      } else {
        var at = want;
        for (var tries = 0; tries < 30 && items.some(function (it) { return M.abs(it.s - at) < 5; }); tries++) at += 3;
        gold.push({ s: M.round(clamp(at, 22, len - 18)), x: R() < 0.5 ? -2.6 : 2.6, need: 0 });
      }
    });
    var t = { i: i, id: ER.trackId(i), world: world, len: len, kap: kap, px: px, pz: pz, th: th, cps: cps, items: items, gold: gold, coins: coins };
    cache[i] = t;
    return t;
  };

  function item(k, s, x, hw, hd, h, extra) {
    var o = { k: k, s: s, x: x, hw: hw, hd: hd, h: h };
    for (var key in extra) o[key] = extra[key];
    return o;
  }
  var LANES = [-2.4, -0.8, 0.8, 2.4];
  function addPattern(items, kind, s, lane, R, d) {
    var L = LANES[M.floor(lane * 4) % 4];
    switch (kind) {
      case 'cone1': items.push(item('cone', s, lane === 0 ? 0 : L, 0.35, 0.35, 0.6)); return s;
      case 'cones2': {
        var gapAt = M.floor(R() * 4);
        for (var j = 0; j < 4; j++) if (j !== gapAt && (j === (gapAt + 1) % 4 || j === (gapAt + 3) % 4)) items.push(item('cone', s, LANES[j], 0.35, 0.35, 0.6));
        return s;
      }
      case 'slalom': {
        var side = R() < 0.5 ? -1 : 1;
        for (var q = 0; q < 3; q++) items.push(item('cone', s + q * 8, side * (q % 2 ? -1.3 : 1.3), 0.35, 0.35, 0.6));
        return s + 16;
      }
      case 'hurdleFull': items.push(item('hurdle', s, 0, ER.TRACK_W, 0.25, 0.5, { full: true })); return s;
      case 'hurdleHalf': {
        var hs = R() < 0.5 ? -1 : 1;
        items.push(item('hurdle', s, hs * 2.1, 2.2, 0.25, 0.5, { full: false })); return s;
      }
      case 'puddle': items.push(item('puddle', s, clamp(L * 0.8, -2.2, 2.2), 1.3, 1.0, 0.05)); return s;
      case 'ball': items.push(item('ball', s, 0, 0.55, 0.55, 1.1, { amp: 2.9, per: lerp(4.2, 3, d), ph: R() * 6.28 })); return s;
      case 'critters': {
        var nc = 1 + M.floor(R() * (1 + d * 2.5));
        for (var c = 0; c < nc; c++) items.push(item('critter', s + c * 3.5, 0, 0.35, 0.3, 0.5, { sp: lerp(1.1, 1.9, R()), ph: R() * 14 }));
        return s + (nc - 1) * 3.5;
      }
      case 'sprinkler': {
        var sx = clamp(L, -2.4, 2.4);
        items.push(item('sprinkler', s, sx, 0.85, 0.85, 3, { per: 2.6, on: 1.3, ph: R() * 2.6 }));
        if (d > 0.4) items.push(item('sprinkler', s + 9, -sx, 0.85, 0.85, 3, { per: 2.6, on: 1.3, ph: R() * 2.6 }));
        return s + 9;
      }
      case 'pad': {
        var px2 = clamp(L * 0.75, -2.1, 2.1);
        items.push(item('pad', s, px2, 1.35, 1.6, 0.05));
        return s + 3;
      }
      case 'ramp': {
        var rx2 = clamp(L * 0.65, -1.8, 1.8);
        items.push(item('ramp', s, rx2, 1.5, 1.4, 0.5));
        return s + 7;
      }
    }
    return s;
  }

  ER.itemX = function (it, t) {
    if (it.k === 'ball') return it.amp * M.sin(t * 6.2832 / it.per + it.ph);
    if (it.k === 'critter') {
      var span = 7, p = ((t + it.ph) * it.sp) % (span * 2);
      return p < span ? -3.5 + p : 3.5 - (p - span);
    }
    return it.x;
  };
  ER.critterDir = function (it, t) { var p = ((t + it.ph) * it.sp) % 14; return p < 7 ? 1 : -1; };
  ER.sprinklerOn = function (it, t) { return ((t + it.ph) % it.per + it.per) % it.per < it.on; };

  ER.kappa = function (tr, s) { var i = clamp(M.floor(s), 0, tr.len); return tr.kap[i]; };
  ER.frame = function (tr, s, out) {
    var c = clamp(s, 0, tr.len), i = M.min(tr.len - 1, M.floor(c)), f = c - i;
    var th = tr.th[i] + (tr.th[i + 1] - tr.th[i]) * f;
    out = out || {};
    out.x = tr.px[i] + (tr.px[i + 1] - tr.px[i]) * f;
    out.z = tr.pz[i] + (tr.pz[i + 1] - tr.pz[i]) * f;
    if (s > tr.len) { out.x += M.sin(th) * (s - tr.len); out.z -= M.cos(th) * (s - tr.len); }
    out.th = th;
    return out;
  };
  ER.toWorld = function (tr, s, x, out) {
    out = ER.frame(tr, s, out);
    out.x += M.cos(out.th) * x;
    out.z += M.sin(out.th) * x;
    return out;
  };

  /* ------------------------------------------------------------ difficulty */
  // level 0..1 (from Kit.dda in game.js) -> rubber-banding, hurdle clearance, wobble feel.
  ER.tuning = function (level) {
    var l = clamp(level || 0, 0, 1);
    return {
      cpuSpeed: lerp(0.84, 1.07, l),    // CPU base speed relative to player's jog
      rubberLo: lerp(0.78, 0.88, l),    // minimum CPU rubber-band factor when ahead
      rubberHi: lerp(1.10, 1.22, l),    // maximum CPU rubber-band factor when behind
      sens: lerp(0.28, 0.68, l),        // visual wobble liveliness (never causes drop!)
      cradle: lerp(4.4, 2.4, l),        // spoon self-centering pull
      damp: lerp(2.8, 1.8, l),
      hurdleH: lerp(0.32, 0.48, l),
      cpuSkill: lerp(0.50, 0.88, l)
    };
  };

  /* ------------------------------------------------------------ race */
  ER.CPU = [
    { name: 'زوزو', skin: 2 }, { name: 'لولو', skin: 4 }, { name: 'سوسو', skin: 3 }
  ];
  // opts: { humans: 1|2, cpus, tune (ER.tuning), seed, skins: [p1, p2], demo, ready }
  ER.create = function (trackIndex, opts) {
    opts = opts || {};
    var tr = ER.track(trackIndex), demo = !!opts.demo;
    var humans = demo ? 0 : (opts.humans === 2 ? 2 : 1);
    var cpus = opts.cpus == null ? (demo ? 4 : (humans === 2 ? 2 : 3)) : opts.cpus;
    var tune = opts.tune || ER.tuning(0.35), R = rng(opts.seed == null ? 77 : opts.seed);
    var count = humans + cpus, runners = [];
    var lanes = count === 4 ? [-2.4, -0.8, 0.8, 2.4] : [-1.6, 0, 1.6];
    var order = count === 4 ? (humans === 2 ? [1, 2, 0, 3] : [1, 0, 2, 3]) : [1, 0, 2];
    var taken = [], cpuSkins = [];
    for (var h = 0; h < M.max(1, humans); h++) taken.push((opts.skins && opts.skins[h]) || 0);
    [2, 4, 3, 1, 5, 6, 0].forEach(function (sk) { if (taken.indexOf(sk) < 0 && cpuSkins.length < 4) cpuSkins.push(sk); });
    for (var i = 0; i < count; i++) {
      var human = i < humans, cpu = human ? null : ER.CPU[(i - humans) % ER.CPU.length];
      var sk = human ? taken[i] : (demo && i === 0 ? taken[0] : cpuSkins[(i - humans) % cpuSkins.length]);
      runners.push({
        i: i, human: human, name: human ? '' : cpu.name, skin: sk,
        s: 0, x: lanes[order[i]], v: 0, vx: 0, y: 0, vy: 0, air: false, lean: 0,
        e: 0, ev: 0, ph: R() * 6.28, state: 'run', timer: 0, stun: 0, ghost: 0, slow: 0, splash: 0, boost: 0, jumpBuf: 0,
        cracks: 0, coins: 0, combo: 0, comboT: 0,
        centered: true, balT: 0, balCoins: 0, balStreak: 0,
        cp: 0, drops: 0, gold: 0, hits: 0, jumps: 0, cleared: 0, finished: false, finishT: 0, place: 0, warn: false,
        lastHit: -1, hitCd: 0, phase: 0,
        ai: human ? null : { speed: tune.cpuSpeed * (0.97 + 0.06 * R()), tx: lanes[order[i]], seen: {}, react: {}, think: 0, jumpAt: -1 }
      });
    }
    return {
      track: tr, tune: tune, humans: humans, demo: demo, runners: runners, rng: R,
      phase: opts.ready ? 'ready' : 'race', clock: 0, t: 0,
      goldTaken: tr.gold.map(function () { return -1; }),
      coinsTaken: tr.coins.map(function () { return -1; }),
      finishers: 0, over: false, overT: 0, ev: [], lastCount: 0
    };
  };

  ER.launch = function (race) {
    if (!race || race.phase !== 'ready') return false;
    race.phase = 'race';
    race.t = 0;
    for (var i = 0; i < race.runners.length; i++) race.runners[i].v = ER.V_JOG * 0.55;
    return true;
  };

  function emit(race, e) { if (race.ev.length < 64) race.ev.push(e); }

  // inputs[i] for each human: { steer: -1..1, jump (pressed this step) }
  ER.step = function (race, dt, inputs) {
    race.clock += dt;
    if (race.phase === 'ready') {
      // Waiting silently on starting line until the child moves or jumps!
      for (var w = 0; w < race.humans; w++) {
        var rr = race.runners[w], inp0 = (inputs && inputs[w]) || {};
        rr.lean = approach(rr.lean, (inp0.steer || 0) * 0.4, dt * 8);
      }
      places(race);
      return;
    }
    race.t += dt;
    var leader = 0, lead = null;
    for (var i = 0; i < race.runners.length; i++) {
      var r = race.runners[i];
      if (r.human && (!lead || r.s > lead.s)) lead = r;
    }
    for (i = 0; i < race.runners.length; i++) {
      r = race.runners[i];
      var inp = r.human ? (inputs && inputs[i]) || {} : think(race, r, dt, lead);
      stepRunner(race, r, dt, inp);
      if (!r.finished) leader = M.max(leader, r.s);
    }
    places(race);
    if (race.over) race.overT += dt;
  };

  function think(race, r, dt, lead) {
    var a = r.ai, tr = race.track, t = race.t, tune = race.tune, inp = { steer: 0, jump: false };
    var gap = lead ? lead.s - r.s : 0, end = r.s > tr.len * 0.85 ? 0.45 : 1;
    var band = clamp(1 + gap * 0.013 * end, tune.rubberLo || 0.8, tune.rubberHi || 1.18);
    a.vt = ER.V_JOG * a.speed * band;
    a.think -= dt;
    if (a.think <= 0) {
      a.think = 0.12;
      var want = a.tx, jumpAt = -1;
      for (var k = 0; k < tr.items.length; k++) {
        var it = tr.items[k], ds = it.s - r.s;
        if (ds < 0.5 || ds > 16) continue;
        if (it.k === 'pad' || it.k === 'ramp') {
          if (M.abs(it.x - want) < 2.2 && ds > 3) want = it.x;
          continue;
        }
        if (a.react[k] == null) a.react[k] = race.rng() < tune.cpuSkill;
        if (!a.react[k]) continue;
        var arrive = t + ds / M.max(1, r.v), ix = ER.itemX(it, arrive);
        if (it.k === 'sprinkler' && !ER.sprinklerOn(it, arrive) && !ER.sprinklerOn(it, arrive + 0.3)) continue;
        var blocked = M.abs(ix - want) < it.hw + 0.6;
        if (!blocked) continue;
        if (it.k === 'hurdle' && (it.full || ds < 6)) { jumpAt = it.s; continue; }
        if ((it.k === 'puddle' || it.k === 'critter') && ds < 5) { jumpAt = it.s; continue; }
        var best = want, bestCost = 1e9;
        for (var c = -3; c <= 3; c++) {
          var cx = c * 1.1;
          if (M.abs(ix - cx) < it.hw + 0.7) continue;
          var cost = M.abs(cx - r.x);
          if (cost < bestCost) { bestCost = cost; best = cx; }
        }
        want = best;
      }
      a.tx = want;
      a.jumpAt = jumpAt;
    }
    var dx = a.tx - r.x;
    inp.steer = M.abs(dx) < 0.15 ? 0 : clamp(dx * 1.5, -1, 1);
    if (a.jumpAt >= 0) {
      var dj = a.jumpAt - r.s, lead2 = 1.4 + r.v * 0.12;
      if (dj > 0 && dj < lead2) { inp.jump = true; a.jumpAt = -1; }
    }
    return inp;
  }

  function stepRunner(race, r, dt, inp) {
    var tr = race.track, tune = race.tune;
    r.hitCd = M.max(0, r.hitCd - dt);
    r.ghost = M.max(0, r.ghost - dt);
    var stunned = r.stun > 0;
    r.stun = M.max(0, r.stun - dt);
    r.slow = M.max(0, r.slow - dt);
    r.splash = M.max(0, r.splash - dt);
    r.boost = M.max(0, r.boost - dt);
    r.comboT = M.max(0, r.comboT - dt);
    if (r.comboT <= 0) r.combo = 0;

    // Golden Balance speed boost: centered egg glides faster automatically (zero speed-key overload!).
    var vt;
    if (r.finished) vt = 3.5;
    else if (r.human) {
      var balBonus = r.centered ? ER.V_BALANCE + M.min(1.0, r.balStreak * 0.35) : ER.V_JOG;
      vt = r.boost > 0 ? ER.V_TURBO : balBonus;
    } else {
      vt = r.boost > 0 ? ER.V_TURBO * 0.92 : r.ai.vt;
    }
    if (r.slow > 0) vt *= 0.72;
    if (stunned) vt *= 0.62;
    r.v = approach(r.v, vt, (vt > r.v ? (r.boost > 0 ? 20 : 12) : 14) * dt);

    // Sideways weaving: crisp 1-hand steering with soft track curbs.
    var steer = r.finished ? 0 : clamp(inp.steer || 0, -1, 1);
    var vxPrev = r.vx, wallBounce = 0;
    r.vx = approach(r.vx, steer * ER.VX_MAX, 42 * dt);
    r.x += r.vx * dt;
    if (r.x > ER.HALF) {
      r.x = ER.HALF;
      r.vx = -M.max(1.2, M.abs(r.vx) * 0.35);
      wallBounce = 1;
    } else if (r.x < -ER.HALF) {
      r.x = -ER.HALF;
      r.vx = M.max(1.2, M.abs(r.vx) * 0.35);
      wallBounce = -1;
    }
    var ax = wallBounce ? 0 : (r.vx - vxPrev) / dt;

    // Jump (with generous buffer + auto-hop helper after 2 trips on the same hurdle).
    if (r.human && !r.air && r.trips) {
      for (var hk in r.trips) {
        var hi = tr.items[hk], dh = hi.s - r.s;
        if (r.trips[hk] >= 2 && dh > 0 && dh < 1.8 + r.v * 0.12 && M.abs(hi.x - r.x) < hi.hw + 0.4) {
          inp = { steer: inp.steer, jump: true };
          r.helped = true;
        }
      }
    }
    if (inp.jump) r.jumpBuf = 0.22;
    else r.jumpBuf = M.max(0, r.jumpBuf - dt);
    if (r.jumpBuf > 0 && !r.air && !r.finished) {
      r.air = true; r.vy = ER.JUMP_V; r.jumpBuf = 0; r.jumps++;
      emit(race, { t: 'jump', r: r.i });
    }
    if (r.air) {
      r.vy -= ER.GRAVITY * dt;
      r.y += r.vy * dt;
      if (r.y <= 0) {
        r.y = 0; r.air = false; r.vy = 0;
        if (!r.finished) r.ev += (race.rng() - 0.5) * 0.35 * tune.sens;
        emit(race, { t: 'land', r: r.i });
      }
    }

    var s0 = r.s;
    r.s += r.v * dt;
    r.phase += r.v * dt * 1.35;

    // Playful egg wobble + Golden Balance Bonus Coins (NEVER stops/drops on steering!).
    if (!r.finished) eggBalance(race, r, dt, ax, steer);
    if (!r.finished) {
      collide(race, r, s0);
      if (r.human) collect(race, r);
      for (var c = r.cp + 1; c < tr.cps.length; c++) {
        if (r.s >= tr.cps[c]) {
          r.cp = c;
          r.boost = M.max(r.boost, 0.65);
          r.e *= 0.4; r.ev *= 0.4;
          emit(race, { t: 'cp', r: r.i, i: c });
        }
      }
      if (r.s >= tr.len) {
        r.finished = true; r.finishT = race.t; race.finishers++;
        r.place = race.finishers;
        r.e *= 0.3; r.ev = 0;
        emit(race, { t: 'finish', r: r.i, place: r.place, human: r.human });
        if (r.human && race.runners.every(function (q) { return !q.human || q.finished; })) race.over = true;
      }
    }
  }

  function eggBalance(race, r, dt, ax, steer) {
    var tune = race.tune, t = race.t;
    var target = r.human ? steer * 0.55 : clamp(1.2 * r.e + 0.4 * r.ev, -0.7, 0.7);
    r.lean = approach(r.lean, target, dt * 10);
    var v = M.min(1.15, r.v / ER.V_SPRINT);
    var noise = 0.45 * M.sin(4.1 * t + r.ph) + 0.3 * M.sin(8.7 * t + 1.7 * r.ph);
    var amp = tune.sens * (0.18 + 0.65 * v * v);
    if (r.boost > 0) amp *= 0.45;
    if (r.splash > 0) amp *= 1.45;
    // Gentle spring wobble: steering never penalizes with a drop!
    var acc = -r.lean * K_LEAN - ax * K_AX - ER.kappa(race.track, r.s) * r.v * r.v * K_TURN + noise * amp - tune.cradle * r.e;
    r.ev += acc * dt;
    r.ev -= r.ev * tune.damp * dt;
    r.e += r.ev * dt;
    // Soft rubber rim cushion: egg bounces playfully back onto the spoon instead of dropping!
    if (r.e > RIM_MAX) { r.e = RIM_MAX; r.ev = M.min(0, -r.ev * 0.4); }
    else if (r.e < -RIM_MAX) { r.e = -RIM_MAX; r.ev = M.max(0, -r.ev * 0.4); }

    r.warn = M.abs(r.e) > 0.68;
    r.centered = M.abs(r.e) <= ER.BAL_ZONE && r.stun <= 0;
    if (r.human) {
      if (r.centered) {
        r.balT += dt;
        if (r.balT >= ER.BAL_PERIOD) {
          r.balT -= ER.BAL_PERIOD;
          r.balCoins++;
          r.coins++;
          r.balStreak++;
          r.boost = M.max(r.boost, r.balStreak >= 2 ? 0.55 : 0.25);
          emit(race, { t: 'balCoin', r: r.i, streak: r.balStreak, s: r.s, x: r.x });
        }
      } else {
        r.balT = M.max(0, r.balT - dt * 0.5);
      }
    }
  }

  var IMPULSE = { cone: 1.05, hurdle: 1.25, ball: 1.5, critter: 1.25, sprinkler: 1.35 };
  function collide(race, r, s0) {
    var tr = race.track, t = race.t, items = tr.items, tune = race.tune;
    for (var k = 0; k < items.length; k++) {
      var it = items[k];
      if (it.s - it.hd - 0.3 > r.s) break;
      if (it.s + it.hd + 0.3 < s0) continue;
      var ix = ER.itemX(it, t);
      if (M.abs(r.x - ix) > it.hw + 0.35) continue;
      // Turbo speed pads & jump ramps always trigger!
      if (it.k === 'pad') {
        if (r.y < 0.6 && !(r.lastHit === k && r.hitCd > 0)) {
          r.lastHit = k; r.hitCd = 0.5;
          r.boost = M.max(r.boost, 1.65);
          r.v = M.max(r.v, ER.V_TURBO * 0.94);
          r.e *= 0.45; r.ev *= 0.35;
          emit(race, { t: 'pad', r: r.i, s: it.s, x: ix });
        }
        continue;
      }
      if (it.k === 'ramp') {
        if (!r.air && !(r.lastHit === k && r.hitCd > 0)) {
          r.lastHit = k; r.hitCd = 0.6;
          r.air = true; r.vy = ER.RAMP_V; r.jumps++;
          r.boost = M.max(r.boost, 1.05);
          r.v = M.max(r.v, ER.V_SPRINT);
          r.e *= 0.5; r.ev *= 0.35;
          emit(race, { t: 'ramp', r: r.i, s: it.s, x: ix });
        }
        continue;
      }
      if (r.ghost > 0) continue;
      var h = it.k === 'hurdle' ? tune.hurdleH : it.h;
      if (it.k === 'sprinkler' && !ER.sprinklerOn(it, t)) continue;
      if (r.y > h) {
        if ((it.k === 'hurdle' || it.k === 'puddle' || it.k === 'critter') && r.lastHit !== k) {
          r.lastHit = k; r.cleared++;
          r.boost = M.max(r.boost, 0.35);
          emit(race, { t: 'clear', r: r.i, k: it.k });
        }
        continue;
      }
      if (r.lastHit === k && r.hitCd > 0) continue;
      r.lastHit = k; r.hitCd = 0.7;
      if (it.k === 'puddle') {
        r.slow = 0.45; r.splash = 0.45; r.balStreak = 0;
        emit(race, { t: 'splash', r: r.i, s: it.s, x: ix });
        continue;
      }
      var side = r.x === ix ? (race.rng() < 0.5 ? -1 : 1) : (r.x > ix ? 1 : -1);
      r.ev += side * IMPULSE[it.k] * (0.85 + 0.3 * race.rng());
      r.hits++;
      r.balStreak = 0; r.balT = 0;
      r.ghost = 0.75;
      r.stun = 0.22;
      r.v *= 0.7;
      if (it.k === 'hurdle') {
        r.trips = r.trips || {}; r.trips[k] = (r.trips[k] || 0) + 1;
        r.air = true; r.vy = 4.6;
      } else if (it.k === 'sprinkler' || it.k === 'ball') {
        r.vx = side * 3.2;
      }
      emit(race, { t: 'hit', r: r.i, k: it.k, i: k, s: it.s, x: ix, human: r.human });
    }
  }

  function collect(race, r) {
    var g = race.track.gold;
    for (var k = 0; k < g.length; k++) {
      if (race.goldTaken[k] >= 0) continue;
      if (M.abs(g[k].s - r.s) < 1.35 && M.abs(g[k].x - r.x) < 1.25 && r.y >= g[k].need) {
        race.goldTaken[k] = r.i; r.gold++;
        emit(race, { t: 'gold', r: r.i, i: k });
      }
    }
    var cs = race.track.coins;
    for (k = 0; k < cs.length; k++) {
      if (race.coinsTaken[k] >= 0) continue;
      if (M.abs(cs[k].s - r.s) < 1.4 && M.abs(cs[k].x - r.x) < 1.35 && M.abs(cs[k].y - (r.y + 0.85)) < 1.6) {
        race.coinsTaken[k] = r.i; r.coins++;
        r.combo = r.comboT > 0 ? r.combo + 1 : 1;
        r.comboT = 2.4;
        emit(race, { t: 'coin', r: r.i, i: k, combo: r.combo });
      }
    }
  }

  function places(race) {
    var list = race.runners.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.place - b.place;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.s - a.s;
    });
    for (var i = 0; i < list.length; i++) list[i].rank = i + 1;
  }
  ER.progress = function (race, r) { return clamp(r.s / race.track.len, 0, 1); };

  /* ------------------------------------------------------------ results */
  // Stars: 1 = finished, 2 = first place, 3 = Golden Balance (<=1 hit or >=3 Golden Balance coins).
  ER.starFlags = function (r) {
    var f = !!r.finished;
    var bal = f && ((r.hits || 0) <= 1 || (r.balCoins || 0) >= 3);
    return [f, f && r.place === 1, bal];
  };
  ER.stars = function (r) {
    if (!r.finished) return 0;
    var fl = ER.starFlags(r);
    return (fl[0] ? 1 : 0) + (fl[1] ? 1 : 0) + (fl[2] ? 1 : 0);
  };
  ER.outcome = function (r) {
    var p = [1, 0.72, 0.44, 0.2][clamp((r.place || 4) - 1, 0, 3)];
    return clamp(p * 0.75 + clamp(0.25 - (r.hits || 0) * 0.05 + (r.balCoins || 0) * 0.03, 0, 0.25), 0, 1);
  };
  ER.reward = function (r) { return (r.gold || 0) + M.floor((r.coins || 0) / 5) + [3, 2, 1, 1][clamp((r.place || 4) - 1, 0, 3)]; };

  /* ------------------------------------------------------------ skins + save */
  ER.RUNNERS = [
    ['رياضي', '#ff4d4d', '#2b59c3', '#3b2416', 'cap', '#ffd23f', 0],
    ['كتكوت', '#ffd23f', '#ff9f1c', '#ffd23f', 'crest', '#ff5a36', 5],
    ['بطل أزرق', '#2ea8ff', '#1b3a8a', '#1f1a17', 'band', '#ffffff', 0],
    ['ديناصور', '#4cd964', '#2a8f3d', '#4cd964', 'spikes', '#ffe14d', 8],
    ['وردي', '#ff6fb5', '#8e44ad', '#6b3b1e', 'bun', '#ff6fb5', 10],
    ['أرنب', '#f4f4f8', '#ff8fb8', '#f4f4f8', 'ears', '#ffb3cf', 12],
    ['رائد فضاء', '#e8eef7', '#ff7a1a', '#e8eef7', 'helmet', '#5bd1ff', 16],
    ['ملك السباق', '#7a3cff', '#2b1a66', '#2b1a10', 'crown', '#ffd23f', 22]
  ].map(function (r) { return { name: r[0], shirt: r[1], shorts: r[2], hair: r[3], hat: r[4], capColor: r[5], price: r[6] }; });
  ER.EGGS = [
    ['أبيض', '#fffaf0', null, 0], ['بني', '#e3b07a', null, 3], ['منقّط', '#fff3df', '#c98a4b', 5],
    ['ديناصور', '#9be564', '#3c8d2f', 8], ['قوس قزح', 'rainbow', null, 12], ['ذهبي', '#ffcc1a', '#fff2a8', 18]
  ].map(function (r) { return { name: r[0], base: r[1], spot: r[2], price: r[3] }; });
  ER.SAVE_VERSION = 2;
  ER.newSave = function () {
    return { v: 2, stars: zeros(9), best: zeros(9), gold: zeros(9), eggs: 0, runner: 0, egg: 0, ownR: [0, 2], ownE: [0], coach: false, duo: false };
  };
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  ER.loadSave = function (raw) {
    var s = ER.newSave();
    if (!raw || typeof raw !== 'object' || raw.v !== 2) return s;
    function nums(a, max) { return Array.isArray(a) ? s.stars.map(function (_, i) { var v = +a[i]; return isFinite(v) ? clamp(v, 0, max) : 0; }) : zeros(9); }
    s.stars = nums(raw.stars, 3).map(M.floor);
    s.best = nums(raw.best, 3600);
    s.gold = nums(raw.gold, 3).map(M.floor);
    s.eggs = isFinite(+raw.eggs) ? clamp(M.floor(+raw.eggs), 0, 99999) : 0;
    function owned(a, list) { var o = (Array.isArray(a) ? a : []).filter(function (i) { return i === (i | 0) && i >= 0 && i < list.length; }); return o; }
    s.ownR = owned(raw.ownR, ER.RUNNERS); if (s.ownR.indexOf(0) < 0) s.ownR.push(0); if (s.ownR.indexOf(2) < 0) s.ownR.push(2);
    s.ownE = owned(raw.ownE, ER.EGGS); if (s.ownE.indexOf(0) < 0) s.ownE.push(0);
    s.runner = s.ownR.indexOf(raw.runner) >= 0 ? raw.runner : 0;
    s.egg = s.ownE.indexOf(raw.egg) >= 0 ? raw.egg : 0;
    s.coach = !!raw.coach;
    s.duo = !!raw.duo;
    return s;
  };
  ER.isOpen = function (save, i) { return i === 0 || save.stars[i - 1] > 0; };
  ER.totalStars = function (save) { return save.stars.reduce(function (a, b) { return a + b; }, 0); };
  ER.nextTrack = function (save) {
    for (var i = 0; i < 9; i++) if (!save.stars[i]) return i;
    var low = 0;
    for (i = 1; i < 9; i++) if (save.stars[i] < save.stars[low]) low = i;
    return low;
  };
  ER.record = function (save, i, r) {
    var stars = ER.stars(r), out = { stars: stars, newStars: M.max(0, stars - save.stars[i]), newBest: false, reward: ER.reward(r) };
    if (!r.finished) return out;
    var wasOpen = i < 8 ? ER.isOpen(save, i + 1) : true;
    save.stars[i] = M.max(save.stars[i], stars);
    if (!save.best[i] || r.finishT < save.best[i]) { out.newBest = !!save.best[i]; save.best[i] = M.round(r.finishT * 100) / 100; }
    save.gold[i] = M.max(save.gold[i], r.gold || 0);
    save.eggs += out.reward;
    out.unlocked = i < 8 && !wasOpen && ER.isOpen(save, i + 1);
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ER;
  else root.ER = ER;
})(this);

/* ركلة البطولة — the pure rules (no DOM, no Kit, no Math.random: wind and spots are seeded).
 * A free kick in metres: the goal line is z = 0 (the goal 7.32 m wide and 2.44 m high, centred
 * on x = 0), the ball starts at (x, 0.11, -distance). Aim a point on the goal, hold to charge
 * the power (the green zone sends the ball right where you aimed; too little drops it into
 * the wall, too much flies it over), and steer it in the air with the arrows or the mouse.
 * A defenders' wall, a keeper who reads the shot, wind, a jumping wall and moving targets
 * come one stadium at a time. Five kicks a stage. Exposes window.FK (and module.exports). */
(function (root) {
  'use strict';
  var FK = root.FK = root.FK || {};
  var G = 9.81, R = 0.11, GW = 3.66, GH = 2.44, WALL_D = 9.15, KEEPER_Z = -0.45, STEP = 1 / 240, WIND = 0.55;
  FK.R = R; FK.GW = GW; FK.GH = GH; FK.G = G; FK.WALL_D = WALL_D; FK.KEEPER_Z = KEEPER_Z;
  FK.KICKS = 5; FK.SWEET = 0.62; FK.LOW = 0.5;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  FK.rng = rng;

  /* ------------------------------------------------------------ stadiums and stages */
  FK.STADIUMS = [
    { name: 'ملعب الحي', sky: ['#7fd3ff', '#d9f4ff'], grass: ['#4fbf4a', '#46ad42'], shirt: '#ff5d5d', crowd: ['#ffb02e', '#ff5d5d', '#3da9ff', '#ffffff'] },
    { name: 'ملعب المدرسة', sky: ['#9ad8ff', '#fff1d0'], grass: ['#58c35a', '#4cb04f'], shirt: '#3da9ff', crowd: ['#3da9ff', '#ffd23f', '#ffffff', '#5fd35a'] },
    { name: 'ملعب الريح', sky: ['#b6c7ff', '#eef1ff'], grass: ['#53b85a', '#479f4e'], shirt: '#a66cf0', crowd: ['#a66cf0', '#ffffff', '#ff7ad9', '#3da9ff'] },
    { name: 'ملعب النجوم', sky: ['#1d2a6b', '#5b4bb7'], grass: ['#3fa34a', '#378f41'], shirt: '#ffb02e', crowd: ['#ffd23f', '#ffffff', '#ff5d5d', '#5fd35a'], night: true },
    { name: 'ملعب البطولة', sky: ['#ff9a5a', '#ffe0a8'], grass: ['#4fb34f', '#45a046'], shirt: '#1c1c2e', crowd: ['#ffd23f', '#1dd1a1', '#ffffff', '#ff5d5d'] }
  ];
  // [distance m, side m] per kick; wall players; keeper skill; wind (m/s, max); jumping wall;
  // targets [[x, y]] on the goal; moving targets; goals needed of five.
  function S(spots, wall, keeper, need, extra) {
    var o = { spots: spots, wall: wall, keeper: keeper, need: need, wind: 0, jump: false, targets: [[-2.9, 1.85], [2.9, 1.85]], moving: false };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  FK.STAGES = [
    S([[17, 0], [17, -2], [18, 2], [17, 0], [18, -3]], 0, 0.05, 2),
    S([[18, 0], [19, -3], [18, 3], [20, 0], [19, -2]], 2, 0.2, 3),
    S([[20, -4], [19, 4], [21, 0], [20, -2], [22, 3]], 3, 0.3, 3),
    S([[20, 0], [21, -5], [20, 5], [22, -2], [21, 2]], 3, 0.35, 3, { targets: [[-2.9, 1.9], [2.9, 1.9], [0, 2.05]] }),
    S([[22, -6], [21, 6], [23, 0], [22, -3], [24, 3]], 4, 0.45, 3),
    S([[21, 3], [23, -4], [22, 5], [24, 0], [23, -6]], 4, 0.5, 3, { targets: [[-3.0, 0.6], [3.0, 0.6], [-2.9, 1.9], [2.9, 1.9]] }),
    S([[19, 0], [20, -3], [21, 3], [20, 0], [22, -2]], 3, 0.4, 3, { wind: 2.5 }),
    S([[21, -4], [20, 4], [22, 0], [23, -3], [21, 5]], 4, 0.45, 3, { wind: 3.5 }),
    S([[22, 0], [23, -5], [22, 5], [24, -2], [23, 2]], 4, 0.55, 3, { wind: 4.5 }),
    S([[20, 0], [21, -3], [20, 4], [22, -1], [21, 2]], 4, 0.5, 3, { jump: true }),
    S([[22, -4], [21, 4], [23, 0], [22, -6], [24, 3]], 5, 0.55, 3, { jump: true, wind: 2 }),
    S([[23, 0], [24, -4], [22, 5], [25, -2], [24, 3]], 5, 0.6, 3, { jump: true, targets: [[-3.0, 0.6], [3.0, 0.6], [-2.9, 1.9], [2.9, 1.9]] }),
    S([[21, 0], [22, -3], [21, 3], [23, 0], [22, -4]], 4, 0.55, 3, { moving: true }),
    S([[23, -4], [22, 4], [24, 0], [23, -5], [25, 2]], 5, 0.6, 3, { moving: true, wind: 3 }),
    S([[23, 0], [24, -4], [23, 5], [25, -2], [24, 3]], 4, 0.6, 3, { moving: true, jump: true, wind: 3 })
  ];
  FK.PER = 3;
  FK.COUNT = FK.STAGES.length;
  // Two friends take turns (ten kicks, five each) from the same spots, no targets.
  FK.DUO = S([[20, 0], [20, 0], [21, -3], [21, -3], [21, 3], [21, 3], [22, -1], [22, -1], [22, 2], [22, 2]], 3, 0.4, 0, { kicks: 10, targets: [] });

  /* ------------------------------------------------------------ a stage */
  // dial 0 easy .. 1 hard: the green zone, the keeper's skill, the wind and the steering.
  FK.create = function (def, dial, seed) {
    var d = clamp(dial == null ? 0.3 : dial, 0, 1), rand = rng(seed || 1);
    var st = {
      def: def, dial: d, rand: rand, kick: 0, goals: 0, points: 0, targets: 0, shots: 0, streak: 0, best: 0, t: 0,
      zone: lerp(0.15, 0.075, d), pspeed: lerp(0.85, 1.2, d), keeper: clamp(def.keeper * lerp(0.7, 1.2, d), 0, 1), steer: lerp(9, 6, d),
      phase: 'aim', aim: { x: 0, y: 1.4 }, power: 0, pdir: 1, charging: false, ball: null, wind: 0, over: false, won: false,
      tx: def.targets.map(function (p) { return { x: p[0], y: p[1], hit: false, x0: p[0] }; }), ev: [], log: []
    };
    setup(st);
    return st;
  };
  function setup(st) {
    var def = st.def, s = def.spots[st.kick % def.spots.length];
    st.spot = { x: s[1], z: -s[0] };
    st.ball = { x: s[1], y: R, z: -s[0], vx: 0, vy: 0, vz: 0, spin: 0, live: false, t: 0 };
    st.wind = def.wind ? Math.round((st.rand() * 2 - 1) * def.wind * lerp(0.7, 1.1, st.dial) * 10) / 10 : 0;
    st.keeperX = 0; st.keeperV = 0; st.keeperDive = 0; st.keeperFor = null;
    st.wallJump = 0; st.phase = 'aim'; st.power = 0; st.pdir = 1; st.charging = false; st.outcome = null; st.wait = 0;
    st.aim = { x: s[1] > 0 ? -1.9 : 1.9, y: 1.5 };
    // the wall stands 9.15 m from the ball towards the middle of the goal
    var dx = -st.spot.x, dz = -st.spot.z, len = Math.hypot(dx, dz);
    st.wall = { x: st.spot.x + dx / len * WALL_D, z: st.spot.z + dz / len * WALL_D, n: def.wall, h: 1.75 };
  }
  FK.wallMen = function (st) {
    var out = [], w = st.wall;
    for (var i = 0; i < w.n; i++) out.push(w.x + (i - (w.n - 1) / 2) * 0.56);
    return out;
  };
  FK.setAim = function (st, x, y) { st.aim.x = clamp(x, -GW - 1, GW + 1); st.aim.y = clamp(y, 0.2, GH + 1); };
  FK.charge = function (st, on) {
    if (st.over) return false;
    if (on && st.phase === 'aim') { st.phase = 'charge'; st.charging = true; st.power = 0; st.pdir = 1; return true; }
    if (!on && st.phase === 'charge') { FK.kick(st, st.power); return true; }
    return false;
  };
  // How much faster (> 1) or slower (< 1) than the aimed kick the ball flies for a power p:
  // a little inside the green zone, a lot outside it. Faster flies higher, slower drops.
  FK.speed = function (st, p) {
    var e = p - FK.SWEET, a = Math.abs(e);
    return 1 + (a <= st.zone ? e * 0.25 : Math.sign(e) * (st.zone * 0.25 + (a - st.zone) * 1.1));
  };
  FK.inZone = function (st, p) { return Math.abs(p - FK.SWEET) <= st.zone; };
  FK.kick = function (st, p) {
    if (st.phase !== 'aim' && st.phase !== 'charge') return;
    var b = st.ball, v = launch(st, p);
    b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.tau = v.tau;
    b.live = true; b.t = 0; b.spin = 0;
    st.phase = 'fly'; st.charging = false; st.shots++; st.lastPower = p;
    st.ev.push({ type: 'kick', power: p, zone: FK.inZone(st, p) });
    // the keeper reads the straight line after his reaction time; a weak keeper guesses a
    // little wrong
    st.keeperFor = { react: lerp(0.45, 0.25, st.keeper), speed: lerp(1.4, 3.6, st.keeper), reach: lerp(0.45, 0.95, st.keeper),
      err: (st.rand() * 2 - 1) * (1 - st.keeper) * 1.4, reread: lerp(0.5, 1.6, st.keeper), want: null };
  };
  // The aimed kick reaches the aim in tau seconds; the power scales its speed. Aimed low, the
  // ball is a fast ground shot that rolls (under a jumping wall), and too much power lifts it.
  function launch(st, p, ball) {
    var b = ball || st.ball, dist = -b.z, tau = 0.88 * (dist / 20), k = FK.speed(st, p), vy;
    if (FK.ground(st)) { tau *= 0.9; vy = Math.max(0, (k - 1.06) * 12); }
    else vy = (st.aim.y - b.y + 0.5 * G * tau * tau) / tau;
    return { vx: (st.aim.x - b.x) / tau * k, vy: vy * k, vz: dist / tau * k, tau: tau / k };
  }
  FK.ground = function (st) { return st.aim.y < FK.LOW; };
  FK.setSpin = function (st, s) { if (st.ball) st.ball.spin = clamp(s, -1, 1); };

  // Where the ball would cross the goal line flying straight on from now.
  function predictX(b) { if (b.vz <= 0) return b.x; var t = -b.z / b.vz; return b.x + b.vx * t; }

  FK.step = function (st, dt) {
    st.t += dt;
    if (st.def.moving) for (var i = 0; i < st.tx.length; i++) { var tg = st.tx[i]; tg.x = clamp(tg.x0 + Math.sin(st.t * 1.1 + i * 2) * 0.9, -GW + 0.5, GW - 0.5); }
    if (st.phase === 'charge') {
      st.power += st.pdir * dt * st.pspeed;
      if (st.power >= 1) { st.power = 1; st.pdir = -1; }
      if (st.power <= 0) { st.power = 0; st.pdir = 1; }
      return;
    }
    if (st.phase === 'done') {
      drift(st, dt);
      st.wait -= dt;
      if (st.wait <= 0) next(st);
      return;
    }
    if (st.phase !== 'fly') return;
    for (var n = 0; n < Math.round(dt / STEP) && st.phase === 'fly'; n++) fly(st, STEP);
  };
  function fly(st, h) {
    var b = st.ball, K = st.keeperFor;
    b.t += h;
    if (st.def.jump && b.t > 0.12 && b.t < 0.72) st.wallJump = Math.sin((b.t - 0.12) / 0.6 * Math.PI) * 0.55; else st.wallJump = 0;
    // steering bends the ball while it is on its way, more and more as it goes (a banana
    // shot), and the wind pushes it
    if (b.z < 0) b.vx += (b.spin * st.steer * (0.3 + 1.5 * Math.min(1, b.t / b.tau)) + st.wind * WIND) * h;
    var px = b.x, py = b.y, pz = b.z;
    b.vy -= G * h;
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    // the keeper reads the line once and dives for it, then only slowly reads the bend
    if (b.t > K.react) {
      var line = predictX(b) + K.err;
      K.want = K.want == null ? line : K.want + (line - K.want) * Math.min(1, h * K.reread);
      var want = clamp(K.want, -GW + 0.3, GW - 0.3), dx = want - st.keeperX;
      st.keeperX += clamp(dx, -K.speed * h, K.speed * h);
      st.keeperDive = clamp(dx / 1.2, -1, 1);
    }
    // the grass: a bounce, and a rolling ball slows down
    if (b.y < R) {
      b.y = R;
      if (b.vy < -1.2) b.vy = -b.vy * 0.45;
      else {
        b.vy = 0;
        var sp = Math.hypot(b.vx, b.vz), k = sp > 0 ? Math.max(0, sp - 2.5 * h) / sp : 0;
        b.vx *= k; b.vz *= k;
      }
    }
    // the wall
    var w = st.wall;
    if (w.n && pz < w.z && b.z >= w.z) {
      var men = FK.wallMen(st), top = w.h + st.wallJump, feet = st.wallJump;
      for (var i = 0; i < men.length; i++) {
        if (Math.abs(b.x - men[i]) < 0.28 + R && b.y < top + R && b.y > feet - R) {
          b.z = w.z - 0.05; b.vz = -Math.abs(b.vz) * 0.3; b.vx *= 0.4; b.vy = Math.abs(b.vy) * 0.3 + 1;
          return end(st, 'wall', { x: b.x, y: b.y, z: b.z });
        }
      }
    }
    // the keeper's line
    if (pz < KEEPER_Z && b.z >= KEEPER_Z) {
      var reachY = 1.9 + 0.35 * st.keeper;
      if (Math.abs(b.x - st.keeperX) < K.reach && b.y < reachY && Math.abs(b.x) < GW) {
        b.vz = -Math.abs(b.vz) * 0.35; b.vx = (b.x - st.keeperX) * 3; b.vy = 2;
        return end(st, 'save', { x: b.x, y: b.y, z: b.z });
      }
    }
    // the goal line
    if (pz < 0 && b.z >= 0) {
      var ax = Math.abs(b.x);
      if (ax < GW - R && b.y < GH - R) {
        var hit = -1;
        for (var j = 0; j < st.tx.length; j++) if (!st.tx[j].hit && Math.hypot(b.x - st.tx[j].x, b.y - st.tx[j].y) < 0.42 + R) hit = j;
        b.vz *= 0.25; b.vx *= 0.3;
        return end(st, 'goal', { x: b.x, y: b.y, target: hit });
      }
      if ((ax < GW + R + 0.05 && ax > GW - R - 0.05 && b.y < GH + R) || (b.y > GH - R - 0.05 && b.y < GH + R + 0.05 && ax < GW + R)) {
        b.vz = -Math.abs(b.vz) * 0.5; b.vy = Math.abs(b.vy) * 0.4;
        return end(st, 'post', { x: b.x, y: b.y });
      }
      return end(st, b.y >= GH ? 'over' : 'wide', { x: b.x, y: b.y });
    }
    if (b.t > 3.5 || (b.vz < 0.5 && b.y <= R + 0.01)) return end(st, 'short', { x: b.x, y: b.y, z: b.z });
  }
  // After the outcome the ball just flies on (into the net, back off the wall, into the crowd).
  function drift(st, dt) {
    var b = st.ball, goal = st.outcome && st.outcome.kind === 'goal';
    b.vy -= G * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) > 1 ? -b.vy * 0.4 : 0; b.vx *= 0.96; b.vz *= 0.96; }
    if (goal && b.z > 1.55) { b.z = 1.55; b.vz = 0; b.vx *= 0.5; }
    if (b.z > 14) { b.z = 14; b.vz = 0; }
  }
  function end(st, kind, at) {
    st.phase = 'done'; st.wait = kind === 'goal' ? 1.6 : 1.3;
    var goal = kind === 'goal', pts = 0;
    if (goal) {
      st.goals++; pts = 1; st.streak++; st.best = Math.max(st.best, st.streak);
      if (at.target >= 0) { st.tx[at.target].hit = true; st.targets++; pts++; }
    } else st.streak = 0;
    st.points += pts;
    st.outcome = { kind: kind, x: at.x, y: at.y, z: at.z == null ? 0 : at.z, target: goal ? at.target : -1, points: pts, zone: FK.inZone(st, st.lastPower) };
    st.log.push(kind);
    st.ev.push({ type: 'outcome', kind: kind, x: at.x, y: at.y, z: at.z == null ? 0 : at.z, target: goal ? at.target : -1, streak: st.streak, points: pts });
  }
  function next(st) {
    st.kick++;
    if (st.kick >= FK.kicks(st.def)) {
      st.over = true; st.phase = 'over';
      st.won = st.goals >= st.def.need;
      st.ev.push({ type: 'over', won: st.won, goals: st.goals, points: st.points, stars: FK.stars(st) });
      return;
    }
    setup(st);
    st.ev.push({ type: 'next', kick: st.kick });
  }
  FK.kicks = function (def) { return def.kicks || FK.KICKS; };
  // A stage is won with the goals it needs; a goal is a point and a golden ring hit on the way
  // in is one more. The points for one, two and three stars:
  FK.thresholds = function (def) {
    var most = FK.kicks(def) + def.targets.length;
    return [def.need, def.need + 2, Math.min(def.need + 4, most - 1)];
  };
  FK.stars = function (st) {
    if (st.goals < st.def.need) return 0;
    var t = FK.thresholds(st.def), n = 0;
    for (var i = 0; i < 3; i++) if (st.points >= t[i]) n = i + 1;
    return Math.max(1, n);
  };
  // Where the ball will pass the goal line for this aim and power with no steering (for the
  // dotted guide): a list of points.
  FK.guide = function (st, p, n, upTo) {
    var b = st.ball, v = launch(st, p), tau = v.tau, out = [], a = st.wind * WIND;
    for (var i = 0; i <= n; i++) {
      var t = tau * (upTo || 1) * i / n, y = b.y + v.vy * t - 0.5 * G * t * t, vx = v.vx, vz = v.vz;
      out.push({ x: b.x + vx * t + 0.5 * a * t * t, y: Math.max(R, y), z: b.z + vz * t });
    }
    return out;
  };

  /* ------------------------------------------------------------ saves */
  function blank() { var a = []; for (var i = 0; i < FK.COUNT; i++) a.push(0); return a; }
  FK.BALLS = [{ id: 'classic', need: 0 }, { id: 'sun', need: 6 }, { id: 'galaxy', need: 15 }, { id: 'fire', need: 27 }, { id: 'rainbow', need: 40 }];
  FK.loadSave = function (raw) {
    var s = { v: 2, stars: blank(), coach: false, ball: 'classic', duoWins: [0, 0] };
    if (!raw || typeof raw !== 'object') return s;
    for (var i = 0; i < FK.COUNT; i++) { var v = raw.stars && raw.stars[i]; if (typeof v === 'number' && v >= 0 && v <= 3) s.stars[i] = Math.floor(v); }
    if (raw.coach === true) s.coach = true;
    var total = FK.totalStars(s);
    if (FK.BALLS.some(function (b) { return b.id === raw.ball && b.need <= total; })) s.ball = raw.ball;
    if (Array.isArray(raw.duoWins)) for (var k = 0; k < 2; k++) { var w = raw.duoWins[k]; if (typeof w === 'number' && w >= 0 && w < 1e6) s.duoWins[k] = Math.floor(w); }
    return s;
  };
  FK.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  FK.unlocked = function (s) { var k = 0; for (var i = 0; i < FK.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(FK.COUNT - 1, k); };
  FK.record = function (s, idx, stars) {
    var before = FK.unlocked(s), tot = FK.totalStars(s), out = { newStars: 0, opened: -1, ball: null };
    if (stars > s.stars[idx]) { out.newStars = stars - s.stars[idx]; s.stars[idx] = stars; }
    var now = FK.totalStars(s);
    FK.BALLS.forEach(function (b) { if (b.need > tot && b.need <= now) out.ball = b.id; });
    if (FK.unlocked(s) > before) out.opened = FK.unlocked(s);
    return out;
  };

  if (typeof module === 'object' && module.exports) module.exports = FK;
})(typeof window !== 'undefined' ? window : this);

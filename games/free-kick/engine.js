/* ركلة البطولة — the pure rules (no page, no timers, no randomness of its own: every spot,
 * gust and keeper guess comes from a seeded generator).
 *
 * A free kick in metres: the goal line is z = 0 (the goal 7.32 m wide and 2.44 m high, centred
 * on x = 0) and the ball starts at (x, 0.11, -distance). The child aims at a point of the
 * goal and holds to fill the power meter, which rises and falls; letting go in the green
 * zone sends the ball right where it was aimed. The kick bends by itself around (or dips
 * over) the defenders' wall, so the child's two jobs are where and when: pick a spot the
 * keeper cannot reach and let go in the green. Too soft drops the ball into the wall, too
 * hard lifts it over the bar. A goal is a point, a top corner and a golden ring one more each.
 *
 * Stages: five kicks, a number of goals to score. Every stadium has its own keeper: a sleepy
 * one, one who guesses a side before the kick (look at him and shoot the other way), one in
 * the wind, one behind a jumping wall (shoot low under it) and the champion. Sudden Death:
 * kick on and on from new spots with three balls; goals in a row multiply the points. Two
 * friends: ten kicks in turn from the same spots.
 *
 * Exposes FK (and module.exports for Node). */
(function (root) {
  'use strict';
  var FK = root.FK = root.FK || {};
  var G = 9.81, R = 0.11, GW = 3.66, GH = 2.44, WALL_D = 9.15, KEEPER_Z = -0.4, STEP = 1 / 240;
  var CURL = 7, CORNER = 0.85, RING_R = 0.45;
  FK.R = R; FK.GW = GW; FK.GH = GH; FK.G = G; FK.WALL_D = WALL_D; FK.KEEPER_Z = KEEPER_Z;
  FK.KICKS = 5; FK.SWEET = 0.62; FK.RING_R = RING_R; FK.CORNER = CORNER;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  FK.rng = rng;
  FK.clamp = clamp; FK.lerp = lerp;

  /* ------------------------------------------------------------ stadiums, keepers, stages */
  // keeper: react s, dive speed m/s, reach m, guess = chance he picks a side before the kick
  FK.STADIUMS = [
    { name: 'ملعب الحي', keeperName: 'الحارس النعسان', sky: ['#7fd3ff', '#d9f4ff'], grass: ['#4fbf4a', '#46ad42'], shirt: '#ff5d5d', kit: '#ffd23f', crowd: ['#ffb02e', '#ff5d5d', '#3da9ff', '#ffffff'], keeper: { react: 0.34, speed: 2.0, reach: 0.7, guess: 0 } },
    { name: 'ملعب المدرسة', keeperName: 'حارس التخمين', sky: ['#9ad8ff', '#fff1d0'], grass: ['#58c35a', '#4cb04f'], shirt: '#3da9ff', kit: '#ff7ad9', crowd: ['#3da9ff', '#ffd23f', '#ffffff', '#5fd35a'], keeper: { react: 0.3, speed: 3.0, reach: 0.85, guess: 0.85 } },
    { name: 'ملعب الريح', keeperName: 'حارس الريح', sky: ['#b6c7ff', '#eef1ff'], grass: ['#53b85a', '#479f4e'], shirt: '#a66cf0', kit: '#5dffb0', crowd: ['#a66cf0', '#ffffff', '#ff7ad9', '#3da9ff'], keeper: { react: 0.3, speed: 2.5, reach: 0.85, guess: 0.2 } },
    { name: 'ملعب النجوم', keeperName: 'الحارس العملاق', sky: ['#1d2a6b', '#5b4bb7'], grass: ['#3fa34a', '#378f41'], shirt: '#ffb02e', kit: '#3df0ff', crowd: ['#ffd23f', '#ffffff', '#ff5d5d', '#5fd35a'], night: true, keeper: { react: 0.32, speed: 2.3, reach: 1.05, guess: 0.2 } },
    { name: 'ملعب البطولة', keeperName: 'البطل', sky: ['#ff9a5a', '#ffe0a8'], grass: ['#4fb34f', '#45a046'], shirt: '#1c1c2e', kit: '#ff5d5d', crowd: ['#ffd23f', '#1dd1a1', '#ffffff', '#ff5d5d'], keeper: { react: 0.28, speed: 2.9, reach: 0.95, guess: 0.35 } }
  ];
  function S(spots, wall, skill, need, extra) {
    var o = { spots: spots, wall: wall, skill: skill, need: need, wind: 0, jump: false, rings: [[-2.6, 1.6], [2.6, 1.6]], moving: false };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  // spots [distance m, side m]; wall men; keeper skill 0..1; goals needed of five
  FK.STAGES = [
    S([[17, 0], [17, -2], [18, 2], [17, 1], [18, -3]], 0, 0.1, 2, { rings: [[-2.2, 1.2], [2.2, 1.2]] }),
    S([[18, 0], [19, -3], [18, 3], [19, -1], [19, 2]], 2, 0.3, 3),
    S([[19, -4], [19, 4], [20, 0], [20, -2], [21, 3]], 3, 0.45, 3, { rings: [[-2.8, 1.9], [0, 2.0], [2.8, 1.9]] }),
    S([[18, 0], [19, -3], [19, 3], [20, -1], [20, 2]], 3, 0.3, 3),
    S([[20, -4], [20, 4], [21, 0], [21, -2], [22, 3]], 3, 0.5, 3, { rings: [[-2.8, 0.6], [2.8, 0.6]] }),
    S([[21, 3], [21, -4], [22, 0], [22, 5], [23, -2]], 4, 0.6, 3, { rings: [[-2.8, 0.6], [2.8, 0.6], [-2.6, 1.9], [2.6, 1.9]] }),
    S([[19, 0], [19, -3], [20, 3], [20, 0], [21, -2]], 3, 0.35, 3, { wind: 2 }),
    S([[20, -4], [20, 4], [21, 0], [22, -3], [21, 4]], 4, 0.45, 3, { wind: 3 }),
    S([[21, 0], [22, -4], [21, 4], [23, -2], [22, 2]], 4, 0.55, 3, { wind: 4 }),
    S([[19, 0], [20, -3], [20, 3], [21, -1], [21, 2]], 4, 0.4, 3, { jump: true, rings: [[-1.2, 0.35], [1.2, 0.35]] }),
    S([[21, -4], [21, 4], [22, 0], [22, -5], [23, 3]], 5, 0.5, 3, { jump: true, wind: 2 }),
    S([[22, 0], [23, -4], [22, 4], [24, -2], [23, 3]], 5, 0.6, 3, { jump: true, rings: [[-2.8, 0.6], [2.8, 0.6], [-2.6, 1.9], [2.6, 1.9]] }),
    S([[20, 0], [21, -3], [20, 3], [22, 0], [21, -4]], 4, 0.5, 3, { moving: true }),
    S([[22, -4], [21, 4], [23, 0], [22, -5], [24, 2]], 5, 0.6, 3, { moving: true, wind: 3 }),
    S([[22, 0], [23, -4], [22, 5], [24, -2], [23, 3]], 5, 0.7, 4, { moving: true, jump: true, wind: 3, rings: [[-2.6, 1.9], [0, 1.2], [2.6, 1.9]] })
  ];
  FK.PER = 3;
  FK.COUNT = FK.STAGES.length;
  // Two friends take turns: ten kicks, five each, the same spot for both.
  FK.DUO = S([[19, 0], [19, 0], [20, -3], [20, -3], [20, 3], [20, 3], [21, -1], [21, -1], [21, 2], [21, 2]], 3, 0.4, 0, { kicks: 10, rings: [] });
  FK.stadiumOf = function (idx) { return FK.STADIUMS[Math.floor(idx / FK.PER)] || FK.STADIUMS[0]; };

  /* ------------------------------------------------------------ a stage */
  // dial 0 easy .. 1 hard: the green zone, how fast the meter moves and the keeper.
  FK.create = function (def, dial, seed, opts) {
    opts = opts || {};
    var d = clamp(dial == null ? 0.3 : dial, 0, 1), stadium = opts.stadium || FK.STADIUMS[0];
    var st = {
      def: def, dial: d, rand: rng(seed || 1), stadium: stadium, kick: 0, goals: 0, points: 0, rings: 0, corners: 0, shots: 0,
      streak: 0, bestStreak: 0, t: 0, zone: lerp(0.15, 0.075, d), pspeed: lerp(1.15, 1.6, d),
      phase: 'aim', aim: { x: 0, y: 1.4 }, power: 0, pdir: 1, charging: false, ball: null, wind: 0, over: false, won: false,
      endless: !!opts.endless, balls: opts.endless ? 3 : 0, duo: def.kicks === 10 ? [0, 0] : null,
      tx: [], ev: [], log: []
    };
    setup(st);
    return st;
  };
  // Sudden Death: a new spot every kick, harder with every goal, three balls.
  FK.createEndless = function (dial, seed) {
    var def = S([[18, 0]], 2, 0.2, 0, { kicks: 1e9, rings: [] });
    return FK.create(def, dial, seed, { endless: true, stadium: FK.STADIUMS[0] });
  };
  function endlessSpot(st) {
    var g = st.goals, r = st.rand, def = st.def;
    st.stadium = FK.STADIUMS[Math.min(4, Math.floor(g / 4))];
    def.wall = Math.min(5, 2 + Math.floor(g / 3));
    def.skill = Math.min(0.85, 0.2 + g * 0.045);
    def.wind = g >= 5 ? Math.min(4, 1.5 + (g - 5) * 0.25) : 0;
    def.jump = g >= 9 && r() < 0.4;
    def.moving = g >= 12;
    var dist = Math.round(17 + Math.min(7, g * 0.5) + r() * 2), side = Math.round((r() * 2 - 1) * Math.min(6, 2 + g * 0.4));
    def.spots = [[dist, side]];
    def.rings = [];
    var n = g < 3 ? 1 : 1 + Math.floor(r() * 2);
    for (var k = 0; k < n; k++) def.rings.push([Math.round((r() * 2 - 1) * 2.7 * 10) / 10, Math.round((0.5 + r() * 1.5) * 10) / 10]);
  }
  function setup(st) {
    if (st.endless) endlessSpot(st);
    var def = st.def, s = def.spots[st.kick % def.spots.length], K = st.stadium.keeper;
    st.spot = { x: s[1], z: -s[0] };
    st.ball = { x: s[1], y: R, z: -s[0], vx: 0, vy: 0, vz: 0, live: false, t: 0, spin: 0, rot: 0 };
    st.wind = def.wind ? Math.round((st.rand() * 2 - 1) * def.wind * lerp(0.75, 1.1, st.dial) * 10) / 10 : 0;
    if (def.wind && Math.abs(st.wind) < def.wind * 0.4) st.wind = (st.wind < 0 ? -1 : 1) * Math.round(def.wind * 4) / 10;
    var skill = clamp(def.skill * lerp(0.75, 1.2, st.dial), 0, 1);
    st.keeper = {
      x: clamp(st.spot.x * 0.1, -0.5, 0.5), skill: skill, react: lerp(K.react + 0.1, K.react - 0.06, skill),
      speed: K.speed * lerp(0.75, 1.15, skill), reach: K.reach * lerp(0.85, 1.1, skill), dive: 0, want: null, lean: 0, guessed: false,
      err: (st.rand() * 2 - 1) * (1 - skill) * 1.2
    };
    // a guessing keeper picks a side before the kick, and shows it
    var guess = K.guess;
    if (st.rand() < guess) { st.keeper.lean = st.rand() < 0.5 ? -1 : 1; st.keeper.guessed = true; }
    st.wallJump = 0; st.phase = 'aim'; st.power = 0; st.pdir = 1; st.charging = false; st.outcome = null; st.wait = 0;
    st.aim = { x: s[1] > 0 ? -2.2 : 2.2, y: 1.6 };
    var dx = -st.spot.x, dz = -st.spot.z, len = Math.hypot(dx, dz);
    st.wall = { x: st.spot.x + dx / len * WALL_D, z: st.spot.z + dz / len * WALL_D, n: def.wall, h: 1.8 };
    if (st.endless || !st.tx.length) st.tx = def.rings.map(function (p) { return { x: p[0], y: p[1], x0: p[0], hit: false }; });
  }
  FK.wallMen = function (st) {
    var out = [], w = st.wall;
    for (var i = 0; i < w.n; i++) out.push(w.x + (i - (w.n - 1) / 2) * 0.56);
    return out;
  };
  FK.setAim = function (st, x, y) { st.aim.x = clamp(x, -GW - 1.2, GW + 1.2); st.aim.y = clamp(y, 0.15, GH + 1); };
  // on: start filling the meter; off: kick with the power it shows.
  FK.charge = function (st, on) {
    if (st.over) return false;
    if (on && st.phase === 'aim') { st.phase = 'charge'; st.charging = true; st.power = 0; st.pdir = 1; return true; }
    if (!on && st.phase === 'charge') { FK.kick(st, st.power); return true; }
    return false;
  };
  // How much faster (> 1) or slower (< 1) than the aimed kick the ball flies for power p:
  // a little inside the green zone, a lot outside it. Faster flies higher, slower drops.
  FK.speed = function (st, p) {
    var e = p - FK.SWEET, a = Math.abs(e);
    return 1 + (a <= st.zone ? e * 0.2 : Math.sign(e) * (st.zone * 0.2 + (a - st.zone) * (e < 0 ? 1.4 : 0.9)));
  };
  FK.inZone = function (st, p) { return Math.abs(p - FK.SWEET) <= st.zone; };

  /* ------------------------------------------------------------ the flight */
  // The aimed kick: it reaches (aim.x, aim.y) on the goal line in tau seconds with a curl c
  // (m/s², sideways). The power scales the speed. Aimed at the bottom of the goal it is a
  // ground shot that rolls along the grass (and under a jumping wall).
  var ROLL = 5, LOW = 0.45;
  FK.LOW = LOW;
  function plan(st, c, p) {
    var b = st.ball, dist = -b.z, k = FK.speed(st, p == null ? FK.SWEET : p), tau, vx, vy, vz;
    if (st.aim.y <= LOW) {
      tau = 0.7 + dist * 0.012;
      vz = (dist + 0.5 * ROLL * tau * tau) / tau; vy = 0;
      // friction slows the sideways speed too (by the same share as the forward speed)
      vx = (st.aim.x - b.x - 0.5 * c * tau * tau) / (tau * (1 - 0.5 * ROLL * tau / vz));
      return { vx: vx * k, vy: 0, vz: vz * k, c: c, tau: tau / k, ground: true };
    }
    tau = 0.8 + dist * 0.012;
    vx = (st.aim.x - b.x - 0.5 * c * tau * tau) / tau; vy = (st.aim.y - b.y + 0.5 * G * tau * tau) / tau; vz = dist / tau;
    return { vx: vx * k, vy: vy * k, vz: vz * k, c: c, tau: tau / k };
  }
  // Where a planned ball is at time t (wind included).
  function pos(st, v, t) {
    var b = st.ball, a = v.c + st.wind;
    if (v.ground) {
      var sp = Math.hypot(v.vx, v.vz) || 1, d = 0.5 * ROLL * t * t;
      return { x: b.x + v.vx * t - d * v.vx / sp + 0.5 * a * t * t, y: R, z: b.z + v.vz * t - d * v.vz / sp };
    }
    return { x: b.x + v.vx * t + 0.5 * a * t * t, y: b.y + v.vy * t - 0.5 * G * t * t, z: b.z + v.vz * t };
  }
  // How far a planned ball passes from the wall: > 0 clear, < 0 blocked.
  function wallGap(st, v, jumping) {
    var w = st.wall;
    if (!w.n) return 9;
    var t = (w.z - st.ball.z) / v.vz, p = pos(st, v, t), men = FK.wallMen(st);
    var jump = jumping ? jumpAt(st, t) : 0, top = w.h + jump + R, feet = jump - R;
    var side = Math.min(Math.abs(p.x - men[0] + 0.28), Math.abs(p.x - men[men.length - 1] - 0.28));
    var lo = men[0] - 0.28 - R, hi = men[men.length - 1] + 0.28 + R;
    if (p.x < lo || p.x > hi) return side;
    if (p.y > top) return p.y - top;
    if (p.y < feet) return feet - p.y;
    return -Math.min(p.y - feet, top - p.y, p.x - lo, hi - p.x);
  }
  function jumpAt(st, t) { return st.def.jump && t > 0.1 && t < 0.75 ? Math.sin((t - 0.1) / 0.65 * Math.PI) * 0.6 : 0; }
  // The kick bends by itself: of straight, curled left and curled right, the one that clears
  // the wall best at the perfect power.
  FK.curl = function (st) {
    var best = 0, gap = -1e9;
    [0, CURL, -CURL].forEach(function (c) {
      var g = wallGap(st, plan(st, c), true);
      if (g > gap + 0.05) { gap = g; best = c; }
    });
    return best;
  };
  FK.kick = function (st, p) {
    if (st.phase !== 'aim' && st.phase !== 'charge') return;
    var b = st.ball, c = FK.curl(st), v = plan(st, c, p);
    b.vx = v.vx; b.vy = v.vy; b.vz = v.vz; b.c = c; b.tau = v.tau;
    b.live = true; b.t = 0; b.spin = c / CURL;
    st.phase = 'fly'; st.charging = false; st.shots++; st.lastPower = p;
    st.ev.push({ type: 'kick', power: p, zone: FK.inZone(st, p), curl: c });
    var K = st.keeper;
    if (K.guessed) K.want = K.lean * (GW - 0.9);
  };
  // The dotted guide: the first part of the aimed kick at the perfect power.
  FK.guide = function (st, n, upTo) {
    var v = plan(st, FK.curl(st)), out = [];
    for (var i = 0; i <= n; i++) out.push(pos(st, v, v.tau * (upTo || 1) * i / n));
    return out;
  };

  FK.step = function (st, dt) {
    st.t += dt;
    if (st.def.moving) for (var i = 0; i < st.tx.length; i++) { var tg = st.tx[i]; tg.x = clamp(tg.x0 + Math.sin(st.t * 1.2 + i * 2) * 0.9, -GW + 0.5, GW - 0.5); }
    var K = st.keeper;
    if (st.phase === 'aim' || st.phase === 'charge') {
      // the keeper bounces on his toes; a guesser leans to his side more and more
      K.dive = K.guessed ? K.lean * Math.min(0.35, 0.1 + st.t * 0.02) : 0;
    }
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
    var b = st.ball, K = st.keeper;
    b.t += h;
    b.rot += h * (8 + Math.abs(b.spin) * 10);
    st.wallJump = jumpAt(st, b.t);
    var px = b.x, pz = b.z;
    b.vx += (b.c + st.wind) * h;
    b.vy -= G * h;
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    // the keeper: after his reaction he dives for where he reads the ball will cross
    // a keeper who guessed gets up again for a slow ball
    if (K.guessed && b.t > 0.9) { K.guessed = false; K.want = null; }
    if (b.t > K.react) {
      var tl = b.vz > 0 ? -b.z / b.vz : 0, read = b.x + b.vx * tl + 0.5 * (b.c + st.wind) * tl * tl * 0.6 + K.err;
      if (!K.guessed) K.want = K.want == null ? read : K.want + (read - K.want) * Math.min(1, h * 3);
      var want = clamp(K.want, -GW + 0.3, GW - 0.3), dx = want - K.x;
      K.x += clamp(dx, -K.speed * h, K.speed * h);
      K.dive = clamp(K.dive + (clamp(dx / 1.1, -1, 1) - K.dive) * Math.min(1, h * 10), -1, 1);
    }
    // the grass: a bounce, and a rolling ball slows down
    if (b.y < R) {
      b.y = R;
      if (b.vy < -1.2) { b.vy = -b.vy * 0.4; b.vx *= 0.7; b.vz *= 0.7; b.c *= 0.3; }
      else { b.vy = 0; var sp = Math.hypot(b.vx, b.vz), k = sp > 0 ? Math.max(0, sp - ROLL * h) / sp : 0; b.vx *= k; b.vz *= k; }
    }
    // the wall
    var w = st.wall;
    if (w.n && pz < w.z && b.z >= w.z) {
      var men = FK.wallMen(st), top = w.h + st.wallJump, feet = st.wallJump;
      for (var i = 0; i < men.length; i++) {
        if (Math.abs(b.x - men[i]) < 0.28 + R && b.y < top + R && b.y > feet - R) {
          b.z = w.z - 0.05; b.vz = -Math.abs(b.vz) * 0.3; b.vx *= 0.4; b.vy = Math.abs(b.vy) * 0.3 + 1.5; b.c = 0;
          return end(st, 'wall', { x: b.x, y: b.y, z: b.z, man: i });
        }
      }
    }
    // the keeper's line
    if (pz < KEEPER_Z && b.z >= KEEPER_Z) {
      var slow = b.y < 0.35 && b.vz < 12, reachY = 1.95 + 0.3 * K.skill;
      var reach = K.reach + (slow ? 0.7 : b.y < 0.6 ? 0.25 : 0) - (b.y > GH - 0.5 && Math.abs(b.x) > GW - 1 ? 0.45 : 0);
      if (Math.abs(b.x - K.x) < reach && b.y < reachY && Math.abs(b.x) < GW) {
        b.vz = -Math.abs(b.vz) * 0.3; b.vx = (b.x - K.x) * 4 + (b.x > 0 ? 2 : -2); b.vy = 2.5; b.c = 0;
        return end(st, 'save', { x: b.x, y: b.y, z: b.z });
      }
    }
    // the goal line
    if (pz < 0 && b.z >= 0) {
      var ax = Math.abs(b.x);
      if (ax < GW - R && b.y < GH - R) {
        var hit = -1;
        for (var j = 0; j < st.tx.length; j++) if (!st.tx[j].hit && Math.hypot(b.x - st.tx[j].x, b.y - st.tx[j].y) < RING_R + R) hit = j;
        b.vz *= 0.3; b.vx *= 0.3; b.c = 0;
        return end(st, 'goal', { x: b.x, y: b.y, ring: hit, corner: ax > GW - CORNER && b.y > GH - CORNER });
      }
      if ((ax < GW + R + 0.05 && ax > GW - R - 0.05 && b.y < GH + R) || (b.y > GH - R - 0.05 && b.y < GH + R + 0.05 && ax < GW + R)) {
        b.vz = -Math.abs(b.vz) * 0.5; b.vy = Math.abs(b.vy) * 0.4; b.c = 0;
        return end(st, 'post', { x: b.x, y: b.y });
      }
      return end(st, b.y >= GH ? 'over' : 'wide', { x: b.x, y: b.y });
    }
    if (b.t > 3.5 || (b.vz < 0.5 && b.y <= R + 0.01)) return end(st, 'short', { x: b.x, y: b.y, z: b.z });
  }
  // After the outcome the ball flies on: into the net, back off the wall, into the crowd.
  function drift(st, dt) {
    var b = st.ball, goal = st.outcome && st.outcome.kind === 'goal';
    b.vy -= G * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    b.rot += dt * 4;
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) > 1 ? -b.vy * 0.4 : 0; b.vx *= 0.96; b.vz *= 0.96; }
    if (goal && b.z > 1.5) { b.z = 1.5; b.vz = 0; b.vx *= 0.5; }
    if (b.z > 14) { b.z = 14; b.vz = 0; }
  }
  // Points for goals in a row in Sudden Death: ×1, ×2 from three, ×3 from six, ×4 from nine.
  FK.mult = function (streak) { return Math.min(4, 1 + Math.floor(streak / 3)); };
  function end(st, kind, at) {
    st.phase = 'done'; st.wait = kind === 'goal' ? 1.5 : 1.2;
    var goal = kind === 'goal', pts = 0, mult = 1;
    if (goal) {
      st.goals++; pts = 1; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak);
      if (at.ring >= 0) { st.tx[at.ring].hit = true; st.rings++; pts++; }
      if (at.corner) { st.corners++; pts++; }
      if (st.endless) { mult = FK.mult(st.streak - 1); pts *= mult; }
      if (st.duo) st.duo[st.kick % 2]++;
    } else {
      st.streak = 0;
      if (st.endless) st.balls--;
    }
    st.points += st.duo ? 0 : pts;
    st.outcome = { kind: kind, x: at.x, y: at.y, z: at.z == null ? 0 : at.z, ring: goal ? at.ring : -1, corner: !!(goal && at.corner), points: pts, mult: mult, zone: FK.inZone(st, st.lastPower), power: st.lastPower };
    st.log.push(kind);
    st.ev.push({ type: 'outcome', kind: kind, x: at.x, y: at.y, z: st.outcome.z, ring: st.outcome.ring, corner: st.outcome.corner, streak: st.streak, points: pts, mult: mult, balls: st.balls });
  }
  function next(st) {
    st.kick++;
    if (st.endless ? st.balls <= 0 : st.kick >= FK.kicks(st.def)) {
      st.over = true; st.phase = 'over';
      st.won = st.endless ? st.goals > 0 : st.duo ? true : st.goals >= st.def.need;
      st.ev.push({ type: 'over', won: st.won, goals: st.goals, points: st.points, stars: FK.stars(st) });
      return;
    }
    setup(st);
    st.ev.push({ type: 'next', kick: st.kick });
  }
  FK.kicks = function (def) { return def.kicks || FK.KICKS; };
  // A stage is won with the goals it needs. Points: a goal 1, a top corner +1, a ring +1.
  FK.thresholds = function (def) { return [def.need, def.need + 2, def.need + 4]; };
  FK.stars = function (st) {
    if (st.endless || st.duo || st.goals < st.def.need) return 0;
    var t = FK.thresholds(st.def), n = 0;
    for (var i = 0; i < 3; i++) if (st.points >= t[i]) n = i + 1;
    return Math.max(1, n);
  };

  /* ------------------------------------------------------------ saves */
  function blank(v) { var a = []; for (var i = 0; i < FK.COUNT; i++) a.push(v); return a; }
  FK.BALLS = [{ id: 'classic', need: 0 }, { id: 'sun', need: 6 }, { id: 'galaxy', need: 15 }, { id: 'fire', need: 27 }, { id: 'rainbow', need: 40 }];
  // v3 adds the best points per stage and the Sudden Death record; older saves keep their
  // stars, ball, coach and the two friends' wins.
  FK.loadSave = function (raw) {
    var s = { v: 3, stars: blank(0), best: blank(0), coach: false, ball: 'classic', duoWins: [0, 0], sudden: 0 };
    if (!raw || typeof raw !== 'object') return s;
    for (var i = 0; i < FK.COUNT; i++) {
      var v = raw.stars && raw.stars[i], b = raw.best && raw.best[i];
      if (typeof v === 'number' && v >= 0 && v <= 3) s.stars[i] = Math.floor(v);
      if (raw.v === 3 && typeof b === 'number' && b >= 0 && b < 100) s.best[i] = Math.floor(b);
    }
    if (raw.coach === true) s.coach = true;
    var total = FK.totalStars(s);
    if (FK.BALLS.some(function (b) { return b.id === raw.ball && b.need <= total; })) s.ball = raw.ball;
    if (Array.isArray(raw.duoWins)) for (var k = 0; k < 2; k++) { var w = raw.duoWins[k]; if (typeof w === 'number' && w >= 0 && w < 1e6) s.duoWins[k] = Math.floor(w); }
    if (typeof raw.sudden === 'number' && raw.sudden > 0 && raw.sudden < 1e6) s.sudden = Math.floor(raw.sudden);
    return s;
  };
  FK.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  FK.unlocked = function (s) { var k = 0; for (var i = 0; i < FK.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(FK.COUNT - 1, k); };
  FK.suddenOpen = function (s) { return s.stars[0] > 0 || s.sudden > 0; };
  FK.record = function (s, idx, stars, points) {
    var before = FK.unlocked(s), tot = FK.totalStars(s), out = { newStars: 0, opened: -1, ball: null, best: false, sudden: false };
    var suddenBefore = FK.suddenOpen(s);
    if (stars > s.stars[idx]) { out.newStars = stars - s.stars[idx]; s.stars[idx] = stars; }
    if (points > s.best[idx]) { out.best = s.best[idx] > 0; s.best[idx] = points; }
    var now = FK.totalStars(s);
    FK.BALLS.forEach(function (b) { if (b.need > tot && b.need <= now) out.ball = b.id; });
    if (FK.unlocked(s) > before) out.opened = FK.unlocked(s);
    if (!suddenBefore && FK.suddenOpen(s)) out.sudden = true;
    return out;
  };
  FK.recordSudden = function (s, points) { if (points > s.sudden) { s.sudden = points; return true; } return false; };

  if (typeof module === 'object' && module.exports) module.exports = FK;
})(typeof globalThis !== 'undefined' ? globalThis : this);

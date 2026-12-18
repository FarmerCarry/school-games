/* ضربة الطلاء — the rules, with no drawing and no page: three paint arenas made of boxes,
 * players and bots that run, jump, fire paint blobs and lob paint balloons, pickups, splats and
 * respawns, free-for-all and team matches, and the save. x and z are the floor, y points up.
 * A seeded random keeps every match repeatable for the tests. UMD. */
(function (root) {
  'use strict';
  var SP = {}, M = Math;
  var R = 0.45, EYE = 1.45, TOP = 1.75, GRAV = 22, JUMP = 8, SPEED = 6.2, STEP = 0.35, HALF = 20;
  SP.R = R; SP.EYE = EYE; SP.TOP = TOP; SP.HALF = HALF; SP.SPEED = SPEED;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  SP.clamp = clamp;
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6d2b79f5) >>> 0; var t = s; t = M.imul(t ^ (t >>> 15), t | 1); t ^= t + M.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  SP.rng = rng;
  function wrap(a) { while (a > M.PI) a -= M.PI * 2; while (a < -M.PI) a += M.PI * 2; return a; }
  SP.wrap = wrap;

  /* ------------------------------------------------------------ arenas
   * boxes: [x, z, w, d, h, kind] centred on (x, z), from the floor up to h. kind picks a colour.
   * spawns: [x, z]. items: [x, z, type] with type heal | rapid | mega | balloons. */
  SP.MAPS = [
    { id: 'playground', name: 'ساحة اللعب', sky: '#9fdcff', floor: '#7fd36a', fog: 70,
      colors: ['#ffb84d', '#4dc3ff', '#ff6fa8', '#a98bff', '#f2f2f2'],
      boxes: [[0, 0, 4, 4, 1.1, 0], [0, 0, 2, 2, 2.6, 1], [-9, -9, 5, 1, 1.6, 2], [9, 9, 5, 1, 1.6, 2], [-9, 9, 1, 5, 1.6, 3], [9, -9, 1, 5, 1.6, 3],
        [-14, 0, 2, 6, 1, 0], [14, 0, 2, 6, 1, 0], [0, -14, 6, 2, 1, 1], [0, 14, 6, 2, 1, 1],
        [-5, 4, 1.4, 1.4, 0.6, 4], [5, -4, 1.4, 1.4, 0.6, 4], [-16, -15, 3, 3, 2.2, 3], [16, 15, 3, 3, 2.2, 3], [16, -15, 2, 2, 0.6, 4], [-16, 15, 2, 2, 0.6, 4]],
      spawns: [[-18.5, -18.5], [18.5, 18.5], [-17, 17], [17, -17], [0, -18], [0, 18], [-18, 0], [18, 0], [-7, -3], [7, 3]],
      items: [[1.4, 1.4, 'mega', 1.1], [-12, -12, 'heal'], [12, 12, 'heal'], [12, -5, 'rapid'], [-12, 5, 'balloons'], [-5, 12, 'heal'], [5, -12, 'balloons']] },
    { id: 'snowfort', name: 'قلعة الثلج', sky: '#cfe9ff', floor: '#f4f8ff', fog: 60,
      colors: ['#ffffff', '#bfe3ff', '#8ecbff', '#ff8a8a', '#d7d0ff'],
      boxes: [[0, 0, 8, 1, 1.4, 0], [0, 0, 1, 8, 1.4, 0], [-10, -6, 1, 6, 1.4, 1], [10, 6, 1, 6, 1.4, 1], [-6, 10, 6, 1, 1.4, 1], [6, -10, 6, 1, 1.4, 1],
        [-13, -13, 4, 4, 0.7, 2], [-13, -13, 2, 2, 1.4, 2], [13, 13, 4, 4, 0.7, 2], [13, 13, 2, 2, 1.4, 2],
        [13, -13, 3, 3, 2.4, 3], [-13, 13, 3, 3, 2.4, 3], [-4, -5, 1.5, 1.5, 0.8, 4], [4, 5, 1.5, 1.5, 0.8, 4], [5, -5, 1.5, 1.5, 0.8, 4], [-5, 5, 1.5, 1.5, 0.8, 4]],
      spawns: [[-18, -8], [18, 8], [-8, 18], [8, -18], [-18, 18], [18, -18], [-3, -17], [3, 17], [17, -2], [-17, 2]],
      items: [[-13, -13, 'mega', 1.4], [13, 13, 'rapid', 1.4], [0, -6, 'heal'], [0, 6, 'heal'], [-7, 0, 'balloons'], [7, 0, 'balloons'], [13, -6, 'heal']] },
    { id: 'factory', name: 'مصنع الألوان', sky: '#ffd9b3', floor: '#c9c3d6', fog: 55,
      colors: ['#ffc94d', '#5ad1a8', '#ff7a59', '#7aa8ff', '#9b8fb3'],
      boxes: [[-6, -6, 2, 2, 3, 4], [6, 6, 2, 2, 3, 4], [-6, 6, 2, 2, 3, 4], [6, -6, 2, 2, 3, 4],
        [0, -11, 10, 1.2, 1.2, 0], [0, 11, 10, 1.2, 1.2, 0], [-11, 0, 1.2, 10, 1.2, 1], [11, 0, 1.2, 10, 1.2, 1],
        [-15, -15, 2.5, 2.5, 0.6, 2], [-15, -12.5, 2.5, 2.5, 1.2, 2], [15, 15, 2.5, 2.5, 0.6, 2], [15, 12.5, 2.5, 2.5, 1.2, 2],
        [0, 0, 3, 3, 0.7, 3], [-17, 6, 2, 3, 2, 3], [17, -6, 2, 3, 2, 3], [-3, 16, 1.5, 1.5, 0.9, 2], [3, -16, 1.5, 1.5, 0.9, 2]],
      spawns: [[-18, -18], [18, 18], [-18, 18], [18, -18], [0, -17], [0, 17], [-17, 0], [17, 0], [-8, 0], [8, 0]],
      items: [[0, 0, 'mega', 0.7], [-15, -12.5, 'rapid', 1.2], [15, 12.5, 'balloons', 1.2], [-8, -14, 'heal'], [8, 14, 'heal'], [14, -14, 'heal'], [-14, 14, 'heal']] }
  ];
  SP.MODES = {
    ffa: { name: 'الكل ضد الكل', bots: 5, target: 10, time: 120 },
    team: { name: 'فريقان', bots: 7, target: 20, time: 150 }
  };
  SP.TEAMS = [{ name: 'الوردي', color: '#ff4fa3' }, { name: 'الأزرق', color: '#2f9bff' }];
  SP.BOT_COLORS = ['#ffb020', '#22c55e', '#a855f7', '#06b6d4', '#ef4444', '#f97316', '#84cc16', '#eab308'];
  SP.BOT_NAMES = ['بندق', 'فلفل', 'كوكو', 'زعتر', 'لولو', 'سمسم', 'توتو', 'ميمو', 'نونو', 'بسبوسة', 'ريمو', 'فستق'];
  SP.ITEMS = { heal: { name: 'منظّف الطلاء' }, rapid: { name: 'رشاش سريع', t: 8 }, mega: { name: 'كرات عملاقة', t: 8 }, balloons: { name: 'بالونات' } };
  var SHOT = { speed: 42, grav: 5, dmg: 34, cd: 0.16 }, BALLOON = { speed: 15, up: 6, grav: 20, dmg: 80, r: 2.6, cd: 1 };
  SP.SHOT = SHOT; SP.BALLOON = BALLOON;

  /* ------------------------------------------------------------ geometry */
  function boxOf(b) { return { x0: b[0] - b[2] / 2, x1: b[0] + b[2] / 2, z0: b[1] - b[3] / 2, z1: b[1] + b[3] / 2, h: b[4], k: b[5] }; }
  // the height of the floor under (x, z) for something at height y (it can step up a little)
  function floorAt(m, x, z, y, r) {
    var f = 0;
    for (var i = 0; i < m.boxes.length; i++) {
      var b = m.boxes[i];
      if (x > b.x0 - r * 0.6 && x < b.x1 + r * 0.6 && z > b.z0 - r * 0.6 && z < b.z1 + r * 0.6 && y >= b.h - STEP && b.h > f) f = b.h;
    }
    return f;
  }
  SP.floorAt = function (w, x, z, y) { return floorAt(w.map, x, z, y, R); };
  // is (x, y, z) inside a box (or under the floor)?
  function solid(m, x, y, z) {
    if (y <= 0) return true;
    for (var i = 0; i < m.boxes.length; i++) { var b = m.boxes[i]; if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y < b.h) return b; }
    return false;
  }
  SP.solid = function (w, x, y, z) { return solid(w.map, x, y, z); };
  // can a look go from a to b (both [x, y, z]) without a box in the way?
  function see(m, ax, ay, az, bx, by, bz) {
    var d = M.hypot(bx - ax, by - ay, bz - az), n = M.ceil(d / 0.4);
    for (var i = 1; i < n; i++) { var t = i / n; if (solid(m, ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)) return false; }
    return true;
  }
  SP.see = function (w, a, b) { return see(w.map, a[0], a[1], a[2], b[0], b[1], b[2]); };

  /* ------------------------------------------------------------ the walking grid for bots */
  function navOf(m) {
    var N = HALF * 2, free = new Uint8Array(N * N);
    for (var gz = 0; gz < N; gz++) for (var gx = 0; gx < N; gx++) {
      var x = gx - HALF + 0.5, z = gz - HALF + 0.5, ok = 1;
      for (var i = 0; i < m.boxes.length; i++) { var b = m.boxes[i]; if (b.h > 0.75 && x > b.x0 - 0.55 && x < b.x1 + 0.55 && z > b.z0 - 0.55 && z < b.z1 + 0.55) { ok = 0; break; } }
      if (gx === 0 || gz === 0 || gx === N - 1 || gz === N - 1) ok = 0;
      free[gz * N + gx] = ok;
    }
    return { N: N, free: free };
  }
  function cell(v) { return clamp(M.floor(v + HALF), 0, HALF * 2 - 1); }
  // A path of [x, z] points from (ax, az) to (bx, bz), or null.
  SP.path = function (w, ax, az, bx, bz) {
    var nav = w.nav, N = nav.N, s = cell(az) * N + cell(ax), g = cell(bz) * N + cell(bx);
    if (!nav.free[g]) return null;
    var prev = new Int32Array(N * N).fill(-1), q = [s], head = 0;
    prev[s] = s;
    while (head < q.length) {
      var c = q[head++];
      if (c === g) break;
      var cx = c % N, cz = (c - cx) / N;
      for (var k = 0; k < 8; k++) {
        var dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dz = [0, 0, 1, -1, 1, -1, 1, -1][k], nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        var n = nz * N + nx;
        if (prev[n] >= 0 || !nav.free[n]) continue;
        if (dx && dz && (!nav.free[cz * N + nx] || !nav.free[nz * N + cx])) continue;
        prev[n] = c; q.push(n);
      }
    }
    if (prev[g] < 0) return null;
    var out = [], at = g;
    while (at !== s) { out.push([at % N - HALF + 0.5, M.floor(at / N) - HALF + 0.5]); at = prev[at]; }
    out.reverse();
    // skip points that can be walked to in a straight line
    var smooth = [], from = [ax, az];
    for (var i = 0; i < out.length; i++) {
      var nextP = out[i + 1];
      if (nextP && walkLine(w, from[0], from[1], nextP[0], nextP[1])) continue;
      smooth.push(out[i]); from = out[i];
    }
    return smooth;
  };
  function walkLine(w, ax, az, bx, bz) {
    var nav = w.nav, N = nav.N, d = M.hypot(bx - ax, bz - az), n = M.ceil(d / 0.4);
    for (var i = 0; i <= n; i++) { var t = n ? i / n : 0; if (!nav.free[cell(az + (bz - az) * t) * N + cell(ax + (bx - ax) * t)]) return false; }
    return true;
  }

  /* ------------------------------------------------------------ a match */
  // o: { map, mode, seed, skill (0 easy .. 1 hard), me: {name, color, hat} }
  SP.create = function (o) {
    var mp = SP.MAPS[o.map | 0], mode = SP.MODES[o.mode] ? o.mode : 'ffa', md = SP.MODES[mode];
    var m = { def: mp, boxes: mp.boxes.map(boxOf) };
    var w = { map: m, mode: mode, rnd: rng(o.seed || 1), t: 0, time: md.time, target: md.target, skill: clamp(o.skill == null ? 0.3 : o.skill, 0, 1), assist: o.assist == null ? 1 : clamp(o.assist, 0, 1),
      ents: [], shots: [], items: [], ev: [], over: false, winner: -1, team: [0, 0], nextId: 1 };
    w.nav = navOf(m);
    mp.items.forEach(function (it) { w.items.push({ x: it[0], z: it[1], y: it[3] || 0, type: it[2], t: 0 }); });
    var me = o.me || {};
    w.player = addEnt(w, { name: me.name || 'أنت', color: me.color || '#ff4fa3', hat: me.hat || 'cap', team: mode === 'team' ? 0 : -1, player: true });
    for (var i = 0; i < md.bots; i++) {
      var team = mode === 'team' ? (i < 3 ? 0 : 1) : -1;
      addEnt(w, { name: SP.BOT_NAMES[(i + (o.seed | 0)) % SP.BOT_NAMES.length], color: mode === 'team' ? SP.TEAMS[team].color : SP.BOT_COLORS[i % SP.BOT_COLORS.length],
        hat: ['none', 'cap', 'crown', 'horns', 'bow', 'chef'][i % 6], team: team, bot: true });
    }
    w.ents.forEach(function (e) { spawn(w, e, true); });
    return w;
  };
  function addEnt(w, o) {
    var e = { id: w.nextId++, name: o.name, color: o.color, hat: o.hat, team: o.team, player: !!o.player,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, ground: true, hp: 100, alive: true, dead: 0, shield: 0,
      kills: 0, deaths: 0, streak: 0, best: 0, cd: 0, bcd: 0, balloons: 2, power: '', powerT: 0, hitT: 0, shots: 0, hits: 0, lastHit: null,
      bot: o.bot ? { goal: null, path: null, pathT: 0, target: null, seen: 0, thinkT: 0, strafe: 1, strafeT: 0, jumpT: 0, stuckT: 0, lastX: 0, lastZ: 0 } : null,
      input: { mx: 0, mz: 0, jump: false, fire: false, throwing: false } };
    w.ents.push(e);
    return e;
  }
  // The title screen's demo: the player's painter is played by the computer too.
  SP.autopilot = function (e, on) {
    e.bot = on ? { goal: null, path: null, pathT: 0, target: null, seen: 0, thinkT: 0, strafe: 1, strafeT: 0, jumpT: 0, stuckT: 0, lastX: 0, lastZ: 0 } : null;
    if (!on) { e.input.mx = e.input.mz = 0; e.input.fire = e.input.jump = e.input.throwing = false; }
  };
  function enemies(a, b) { return a !== b && (a.team < 0 || a.team !== b.team); }
  SP.enemies = enemies;
  // the spawn point farthest from enemies
  function spawn(w, e, first) {
    var sp = w.map.def.spawns, best = null, bestD = -1;
    for (var i = 0; i < sp.length; i++) {
      var d = 99;
      for (var j = 0; j < w.ents.length; j++) { var o = w.ents[j]; if (o !== e && o.alive && (!first || o.spawned)) { if (enemies(e, o) || first) d = M.min(d, M.hypot(o.x - sp[i][0], o.z - sp[i][1])); } }
      d += w.rnd() * 3;
      if (e.team === 0 && w.mode === 'team') d += sp[i][0] < 0 ? 6 : 0;
      if (e.team === 1 && w.mode === 'team') d += sp[i][0] > 0 ? 6 : 0;
      if (d > bestD) { bestD = d; best = sp[i]; }
    }
    e.x = best[0]; e.z = best[1]; e.y = 0; e.vx = e.vy = e.vz = 0; e.ground = true;
    e.yaw = M.atan2(e.x, e.z); e.pitch = 0;   // facing the middle
    e.hp = 100; e.alive = true; e.dead = 0; e.shield = first ? 0 : 2; e.spawned = true;
    e.power = ''; e.powerT = 0;
    if (e.bot) { e.bot.goal = null; e.bot.path = null; e.bot.target = null; e.bot.seen = 0; }
  }

  /* ------------------------------------------------------------ moving */
  function move(w, e, dt) {
    var inp = e.input, s = SPEED * (e.bot ? 0.78 + 0.2 * w.skill : 1);
    // input is relative to where the body faces (yaw 0 looks down -z)
    var fx = -M.sin(e.yaw), fz = -M.cos(e.yaw), rx = -fz, rz = fx;
    var wx = (fx * inp.mz + rx * inp.mx), wz = (fz * inp.mz + rz * inp.mx), l = M.hypot(wx, wz);
    if (l > 1) { wx /= l; wz /= l; }
    var acc = e.ground ? 14 : 4;
    e.vx += (wx * s - e.vx) * M.min(1, acc * dt);
    e.vz += (wz * s - e.vz) * M.min(1, acc * dt);
    if (inp.jump && e.ground) { e.vy = JUMP; e.ground = false; w.ev.push({ type: 'jump', e: e }); }
    e.vy -= GRAV * dt;
    var nx = e.x + e.vx * dt, nz = e.z + e.vz * dt, ny = e.y + e.vy * dt;
    // walls: push the circle out of boxes it is not standing on
    var m = w.map;
    for (var i = 0; i < m.boxes.length; i++) {
      var b = m.boxes[i];
      if (ny >= b.h - STEP) continue;
      var cx = clamp(nx, b.x0, b.x1), cz = clamp(nz, b.z0, b.z1), dx = nx - cx, dz = nz - cz, d = M.hypot(dx, dz);
      if (d < R) {
        if (d < 1e-6) { // inside: leave by the nearest side
          var o = [nx - b.x0, b.x1 - nx, nz - b.z0, b.z1 - nz], k = o.indexOf(M.min.apply(null, o));
          if (k === 0) nx = b.x0 - R; else if (k === 1) nx = b.x1 + R; else if (k === 2) nz = b.z0 - R; else nz = b.z1 + R;
        } else { nx = cx + dx / d * R; nz = cz + dz / d * R; }
      }
    }
    nx = clamp(nx, -HALF + R, HALF - R); nz = clamp(nz, -HALF + R, HALF - R);
    var f = floorAt(m, nx, nz, e.y, R);
    if (ny <= f) { if (!e.ground && e.vy < -9) w.ev.push({ type: 'land', e: e }); ny = f; e.vy = 0; e.ground = true; }
    else e.ground = ny - f < 0.02;
    e.vx = (nx - e.x) / dt * 0.999 || 0; e.vz = (nz - e.z) / dt * 0.999 || 0;
    e.x = nx; e.y = ny; e.z = nz;
  }

  /* ------------------------------------------------------------ firing */
  function eye(e) { return [e.x, e.y + EYE, e.z]; }
  function aimDir(e) { var cp = M.cos(e.pitch); return [-M.sin(e.yaw) * cp, M.sin(e.pitch), -M.cos(e.yaw) * cp]; }
  SP.aimDir = aimDir;
  // A gentle aim help for the player: a shot fired close to someone it can see goes to them.
  function assist(w, e, d, p) {
    var best = null, bestA = 0.085 * w.assist + 0.01;
    for (var i = 0; i < w.ents.length; i++) {
      var o = w.ents[i];
      if (!o.alive || !enemies(e, o) || o.shield > 0) continue;
      var dx = o.x - p[0], dz = o.z - p[2], dist = M.hypot(dx, dz);
      if (dist < 0.5 || dist > 30) continue;
      var yawErr = M.abs(wrap(M.atan2(-dx, -dz) - e.yaw)), dy = o.y + 1 - p[1], pitchErr = M.abs(M.atan2(dy, dist) - e.pitch);
      if (yawErr < bestA && pitchErr < 0.3 && see(w.map, p[0], p[1], p[2], o.x, o.y + 1, o.z)) { bestA = yawErr; best = o; }
    }
    if (!best) return d;
    var t = M.hypot(best.x - p[0], best.z - p[2]) / SHOT.speed;
    var tx = best.x + best.vx * t, ty = best.y + 1 + 0.5 * SHOT.grav * t * t, tz = best.z + best.vz * t;
    var v = [tx - p[0], ty - p[1], tz - p[2]], l = M.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  SP.assist = assist;
  function fire(w, e) {
    var d = aimDir(e), p = eye(e), mega = e.power === 'mega';
    if (e.player && w.assist > 0) d = assist(w, e, d, p);
    // start a little ahead and to the right, where the blaster is
    var sx = p[0] + d[0] * 0.6 - M.cos(e.yaw) * 0.18, sy = p[1] - 0.15 + d[1] * 0.6, sz = p[2] + d[2] * 0.6 + M.sin(e.yaw) * 0.18;
    // bots hit softer and fire slower than you (less so when they are sharp), so a fight lasts long enough to answer
    var bot = !e.player, dmg = bot ? SHOT.dmg * (0.5 + 0.35 * w.skill) : SHOT.dmg;
    w.shots.push({ x: sx, y: sy, z: sz, vx: d[0] * SHOT.speed, vy: d[1] * SHOT.speed, vz: d[2] * SHOT.speed, g: SHOT.grav, owner: e, dmg: mega ? 100 : dmg,
      r: mega ? 0.45 : 0.18, life: 1.6, kind: 'shot', color: e.color });
    e.cd = (e.power === 'rapid' ? SHOT.cd * 0.45 : mega ? SHOT.cd * 1.6 : SHOT.cd) * (bot ? 1.9 - 0.7 * w.skill : 1);
    e.shots++;
    w.ev.push({ type: 'fire', e: e });
  }
  function lob(w, e) {
    var d = aimDir(e), p = eye(e);
    w.shots.push({ x: p[0] + d[0] * 0.6, y: p[1], z: p[2] + d[2] * 0.6, vx: d[0] * BALLOON.speed, vy: d[1] * BALLOON.speed + BALLOON.up, vz: d[2] * BALLOON.speed,
      g: BALLOON.grav, owner: e, dmg: BALLOON.dmg, r: 0.3, life: 3, kind: 'balloon', color: e.color });
    e.balloons--; e.bcd = BALLOON.cd;
    w.ev.push({ type: 'lob', e: e });
  }
  function hurt(w, e, dmg, by, x, y, z) {
    if (!e.alive || e.shield > 0 || e.god) return false;
    e.hp -= dmg; e.hitT = 0.25; e.lastHit = by;
    w.ev.push({ type: 'hit', e: e, by: by, x: x, y: y, z: z });
    if (e.hp <= 0) splat(w, e, by);
    return true;
  }
  function splat(w, e, by) {
    e.alive = false; e.hp = 0; e.dead = 2.6; e.deaths++; e.streak = 0;
    if (by && by !== e) {
      by.kills++; by.streak++; if (by.streak > by.best) by.best = by.streak;
      if (w.mode === 'team') w.team[by.team]++;
    }
    w.ev.push({ type: 'splat', e: e, by: by, x: e.x, y: e.y + 1, z: e.z });
    var lead = w.mode === 'team' ? M.max(w.team[0], w.team[1]) : by ? by.kills : 0;
    if (lead >= w.target) end(w);
  }
  function stepShots(w, dt) {
    var m = w.map;
    for (var i = w.shots.length - 1; i >= 0; i--) {
      var s = w.shots[i], n = s.kind === 'balloon' ? 2 : 3, done = false, hx = 0, hy = 0, hz = 0, surface = null;
      for (var k = 0; k < n && !done; k++) {
        var h = dt / n;
        s.vy -= s.g * h;
        s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
        if (M.abs(s.x) > HALF || M.abs(s.z) > HALF) { done = true; surface = { n: M.abs(s.x) > HALF ? [-M.sign(s.x), 0, 0] : [0, 0, -M.sign(s.z)] }; s.x = clamp(s.x, -HALF, HALF); s.z = clamp(s.z, -HALF, HALF); break; }
        // people
        for (var j = 0; j < w.ents.length; j++) {
          var e = w.ents[j];
          if (!e.alive || e === s.owner || (!enemies(s.owner, e) && w.mode === 'team')) continue;
          var cy = clamp(s.y, e.y + 0.2, e.y + TOP - 0.2), d = M.hypot(s.x - e.x, s.y - cy, s.z - e.z);
          if (d < R + s.r + 0.05) {
            done = true;
            if (s.kind === 'shot') { if (hurt(w, e, s.dmg, s.owner, s.x, s.y, s.z)) s.owner.hits++; }
            break;
          }
        }
        if (done) break;
        var b = solid(m, s.x, s.y, s.z);
        if (b) {
          done = true;
          if (s.y <= 0 || b === true) surface = { n: [0, 1, 0] };
          else {
            // the face it went through
            var px = s.x - s.vx * h, py = s.y - s.vy * h, pz = s.z - s.vz * h;
            if (py >= b.h) surface = { n: [0, 1, 0], y: b.h };
            else if (px <= b.x0) surface = { n: [-1, 0, 0], x: b.x0 }; else if (px >= b.x1) surface = { n: [1, 0, 0], x: b.x1 };
            else if (pz <= b.z0) surface = { n: [0, 0, -1], z: b.z0 }; else surface = { n: [0, 0, 1], z: b.z1 };
          }
        }
      }
      s.life -= dt;
      if (!done && s.life > 0) continue;
      hx = surface && surface.x != null ? surface.x : s.x; hy = surface && surface.y != null ? surface.y : s.y <= 0 ? 0 : s.y; hz = surface && surface.z != null ? surface.z : s.z;
      if (s.kind === 'balloon') {
        w.ev.push({ type: 'pop', x: hx, y: hy, z: hz, color: s.color, owner: s.owner });
        for (var q = 0; q < w.ents.length; q++) {
          var t = w.ents[q];
          if (!t.alive || (!enemies(s.owner, t) && t !== s.owner)) continue;
          var dd = M.hypot(t.x - hx, t.y + 0.9 - hy, t.z - hz);
          if (dd < BALLOON.r && t !== s.owner && see(m, hx, hy + 0.3, hz, t.x, t.y + 0.9, t.z)) { if (hurt(w, t, BALLOON.dmg * (1 - dd / BALLOON.r * 0.6), s.owner, t.x, t.y + 1, t.z)) s.owner.hits++; }
        }
      }
      if (surface || s.kind === 'balloon') w.ev.push({ type: 'paint', x: hx, y: hy, z: hz, n: surface ? surface.n : [0, 1, 0], color: s.color, big: s.kind === 'balloon' ? 2.4 : s.r > 0.3 ? 1.5 : 1 });
      w.shots.splice(i, 1);
    }
  }

  /* ------------------------------------------------------------ bots */
  function think(w, e, dt) {
    var b = e.bot, sk = w.skill, inp = e.input;
    inp.mx = inp.mz = 0; inp.jump = inp.fire = inp.throwing = false;
    if (b.frozen) return;
    b.thinkT -= dt;
    if (b.thinkT <= 0) {
      b.thinkT = 0.25;
      // the closest enemy it can see
      var best = null, bd = 32;
      for (var i = 0; i < w.ents.length; i++) {
        var o = w.ents[i];
        if (!o.alive || !enemies(e, o) || o.shield > 1.5) continue;
        var d = M.hypot(o.x - e.x, o.z - e.z);
        if (d < bd && see(w.map, e.x, e.y + EYE, e.z, o.x, o.y + 1.2, o.z)) { bd = d; best = o; }
      }
      if (best !== b.target) { b.target = best; b.seen = 0; }
      // low on paint: go for a cleaner
      if (!best && e.hp < 50) {
        var heal = nearestItem(w, e, 'heal');
        if (heal) setGoal(w, e, heal.x, heal.z);
      }
    }
    var tg = b.target;
    if (tg && (!tg.alive)) { b.target = tg = null; }
    if (tg) {
      b.seen += dt;
      var dx = tg.x - e.x, dz = tg.z - e.z, dist = M.hypot(dx, dz);
      // turn toward the target, slower and looser when easy
      var want = M.atan2(-dx, -dz), turn = (3 + sk * 5) * dt, err = wrap(want - e.yaw);
      e.yaw = wrap(e.yaw + clamp(err, -turn, turn));
      var lead = dist / SHOT.speed, ty = tg.y + 1.1 - (e.y + EYE);
      var wantP = M.atan2(ty + 0.5 * SHOT.grav * lead * lead, dist);
      e.pitch += clamp(wantP - e.pitch, -turn, turn);
      // aim wobble, bigger when easy
      var wob = (0.16 - sk * 0.12) * M.sin(w.t * 3.1 + e.id * 1.7);
      e.yaw = wrap(e.yaw + wob * dt * 6);
      var react = 0.75 - sk * 0.5;
      if (b.seen > react && M.abs(err) < 0.25 && e.cd <= 0 && w.rnd() < 0.35 + sk * 0.5) inp.fire = true;
      if (e.balloons > 0 && e.bcd <= 0 && dist > 7 && dist < 15 && w.rnd() < 0.004 + sk * 0.01) inp.throwing = true;
      // keep a good distance and strafe
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafeT = 0.8 + w.rnd() * 1.4; b.strafe = w.rnd() < 0.5 ? -1 : 1; }
      inp.mx = b.strafe * (0.5 + sk * 0.5);
      inp.mz = dist > 11 ? 1 : dist < 5 ? -0.6 : 0;
      b.jumpT -= dt;
      if (b.jumpT <= 0) { b.jumpT = 1.5 + w.rnd() * 3; if (w.rnd() < 0.25 + sk * 0.3) inp.jump = true; }
      b.goal = null;
    } else {
      if (!b.goal || b.pathT <= 0) {
        var g = wanderGoal(w, e);
        setGoal(w, e, g[0], g[1]);
      }
      b.pathT -= dt;
      walkPath(w, e, dt);
    }
    // stuck against something: hop, or pick somewhere else
    var moved = M.hypot(e.x - b.lastX, e.z - b.lastZ);
    b.lastX = e.x; b.lastZ = e.z;
    if ((inp.mx || inp.mz) && moved < dt * 0.8) { b.stuckT += dt; if (b.stuckT > 0.5) { inp.jump = true; b.goal = null; b.stuckT = 0; b.strafe = -b.strafe; } } else b.stuckT = 0;
  }
  function nearestItem(w, e, type) {
    var best = null, bd = 99;
    w.items.forEach(function (it) { if (it.type === type && it.t <= 0) { var d = M.hypot(it.x - e.x, it.z - e.z); if (d < bd) { bd = d; best = it; } } });
    return best;
  }
  function wanderGoal(w, e) {
    // an item, or a spot near an enemy, or a random spawn
    var r = w.rnd();
    if (r < 0.35) { var its = w.items.filter(function (it) { return it.t <= 0; }); if (its.length) { var it = its[M.floor(w.rnd() * its.length)]; return [it.x, it.z]; } }
    if (r < 0.75) { var foes = w.ents.filter(function (o) { return o.alive && enemies(e, o); }); if (foes.length) { var f = foes[M.floor(w.rnd() * foes.length)]; return [f.x, f.z]; } }
    var sp = w.map.def.spawns[M.floor(w.rnd() * w.map.def.spawns.length)];
    return [sp[0], sp[1]];
  }
  function setGoal(w, e, x, z) {
    var b = e.bot;
    b.goal = [x, z]; b.path = SP.path(w, e.x, e.z, x, z) || []; b.pathT = 4 + w.rnd() * 3;
  }
  function walkPath(w, e, dt) {
    var b = e.bot, p = b.path && b.path[0];
    if (!p) { b.goal = null; return; }
    var dx = p[0] - e.x, dz = p[1] - e.z;
    if (M.hypot(dx, dz) < 0.6) { b.path.shift(); return; }
    var want = M.atan2(-dx, -dz), turn = 6 * dt;
    e.yaw = wrap(e.yaw + clamp(wrap(want - e.yaw), -turn, turn));
    e.pitch *= 0.9;
    e.input.mz = 1;
  }

  /* ------------------------------------------------------------ one frame */
  SP.step = function (w, dt) {
    if (w.over) return;
    w.t += dt;
    for (var i = 0; i < w.ents.length; i++) {
      var e = w.ents[i];
      if (!e.alive) {
        if ((e.dead -= dt) <= 0) { spawn(w, e, false); w.ev.push({ type: 'spawn', e: e }); }
        continue;
      }
      if (e.bot) think(w, e, dt);
      e.cd -= dt; e.bcd -= dt; e.hitT -= dt;
      if (e.shield > 0) e.shield -= dt;
      if (e.powerT > 0 && (e.powerT -= dt) <= 0) { e.power = ''; w.ev.push({ type: 'powerEnd', e: e }); }
      move(w, e, dt);
      if (e.input.fire && e.cd <= 0) { fire(w, e); if (e.shield > 0) e.shield = 0; }
      if (e.input.throwing && e.balloons > 0 && e.bcd <= 0) lob(w, e);
      // paint slowly dries off
      if (e.hp < 100 && e.hitT < -2.5) e.hp = M.min(100, e.hp + 12 * dt);
      // pickups
      for (var k = 0; k < w.items.length; k++) {
        var it = w.items[k];
        if (it.t > 0 || M.hypot(it.x - e.x, it.z - e.z) > 1.1 || M.abs(e.y - it.y) > 1) continue;
        if (it.type === 'heal' && e.hp >= 100) continue;
        take(w, e, it);
      }
    }
    for (var j = 0; j < w.items.length; j++) if (w.items[j].t > 0) w.items[j].t -= dt;
    stepShots(w, dt);
    if (w.t >= w.time) end(w);
  };
  function take(w, e, it) {
    it.t = it.type === 'mega' ? 25 : 15;
    if (it.type === 'heal') e.hp = 100;
    else if (it.type === 'balloons') e.balloons = M.min(5, e.balloons + 2);
    else { e.power = it.type; e.powerT = SP.ITEMS[it.type].t; }
    w.ev.push({ type: 'item', e: e, item: it.type });
  }
  // The order of finish: by splats (then fewer times splatted).
  SP.ranking = function (w) {
    return w.ents.slice().sort(function (a, b) { return b.kills - a.kills || a.deaths - b.deaths || (b.player ? 1 : 0) - (a.player ? 1 : 0); });
  };
  SP.place = function (w, e) { return SP.ranking(w).indexOf(e) + 1; };
  function end(w) {
    if (w.over) return;
    w.over = true;
    var p = w.player, won, draw = false;
    if (w.mode === 'team') { won = w.team[0] > w.team[1]; draw = w.team[0] === w.team[1]; w.winner = draw ? -1 : won ? 0 : 1; }
    // free-for-all: a place on the podium (top three) is a win
    w.place = SP.place(w, p);
    if (w.mode !== 'team') won = w.place <= 3;
    w.result = won ? 'win' : draw ? 'draw' : 'lose';
    w.ev.push({ type: 'over', result: w.result });
  }
  SP.end = end;

  /* ------------------------------------------------------------ coins, levels, the locker, saves */
  SP.COLORS = [{ id: 'pink', c: '#ff4fa3', name: 'وردي', cost: 0 }, { id: 'sky', c: '#2f9bff', name: 'سماوي', cost: 0 }, { id: 'lime', c: '#7ed321', name: 'ليموني', cost: 60 },
    { id: 'sun', c: '#ffc21a', name: 'شمسي', cost: 60 }, { id: 'grape', c: '#9b5cff', name: 'عنبي', cost: 90 }, { id: 'mint', c: '#1fd1b0', name: 'نعناعي', cost: 90 },
    { id: 'lava', c: '#ff5a1f', name: 'حممي', cost: 140 }, { id: 'rainbow', c: '#ff4fa3', name: 'قوس قزح', cost: 260, rainbow: true }];
  SP.HATS = [{ id: 'none', name: 'بلا قبعة', cost: 0 }, { id: 'cap', name: 'كاب', cost: 0 }, { id: 'crown', name: 'تاج', cost: 120 }, { id: 'horns', name: 'قرون', cost: 80 },
    { id: 'bow', name: 'فيونكة', cost: 60 }, { id: 'chef', name: 'قبعة الطاهي', cost: 100 }, { id: 'propeller', name: 'مروحة', cost: 180 }];
  SP.coinsFor = function (w, p) { return p.kills * 3 + (w.result === 'win' ? 15 : w.result === 'draw' ? 8 : 4) + M.min(10, p.best * 2); };
  SP.xpNeed = function (level) { return 60 + level * 25; };
  SP.newSave = function () {
    return { v: 2, coins: 0, xp: 0, level: 1, ownC: ['pink', 'sky'], ownH: ['none', 'cap'], color: 'pink', hat: 'cap',
      bestSplats: 0, bestStreak: 0, matches: 0, wins: 0, mode: 'ffa', map: 0, coach: true, set: { sens: 1, fov: 75, inv: false } };
  };
  function num(v, d, a, b) { v = +v; return isFinite(v) ? clamp(v, a, b) : d; }
  // Reads this version or the old one (same key, 'data'): coins, level, unlocks and settings stay.
  SP.loadSave = function (raw) {
    var s = SP.newSave();
    if (!raw || typeof raw !== 'object') return s;
    s.coins = M.max(0, M.floor(+raw.coins || 0)); s.xp = M.max(0, +raw.xp || 0); s.level = M.max(1, M.floor(+raw.level || 1));
    var okC = SP.COLORS.map(function (c) { return c.id; }), okH = SP.HATS.map(function (h) { return h.id; });
    if (Array.isArray(raw.ownC)) raw.ownC.forEach(function (c) { if (okC.indexOf(c) >= 0 && s.ownC.indexOf(c) < 0) s.ownC.push(c); });
    if (Array.isArray(raw.ownH)) raw.ownH.forEach(function (h) { if (okH.indexOf(h) >= 0 && s.ownH.indexOf(h) < 0) s.ownH.push(h); });
    if (s.ownC.indexOf(raw.color) >= 0) s.color = raw.color;
    if (s.ownH.indexOf(raw.hat) >= 0) s.hat = raw.hat;
    s.bestSplats = M.max(0, +raw.bestSplats || 0); s.bestStreak = M.max(0, +raw.bestStreak || 0);
    s.matches = M.max(0, +raw.matches || 0); s.wins = M.max(0, +raw.wins || 0);
    s.mode = raw.mode === 'team' ? 'team' : 'ffa'; s.map = num(raw.map, 0, 0, SP.MAPS.length - 1) | 0;
    s.coach = raw.v === 2 ? raw.coach !== false : !s.matches;
    var st = raw.set && typeof raw.set === 'object' ? raw.set : {};
    s.set = { sens: num(st.sens, 1, 0.2, 3), fov: num(st.fov, 75, 60, 95), inv: !!st.inv };
    return s;
  };
  // A finished match into the save: coins, experience, records. Returns what changed.
  SP.reward = function (s, w) {
    var p = w.player, coins = SP.coinsFor(w, p), xp = 20 + p.kills * 6 + (w.result === 'win' ? 25 : 0), up = 0;
    s.coins += coins; s.matches++; if (w.result === 'win') s.wins++;
    var rec = p.kills > s.bestSplats;
    s.bestSplats = M.max(s.bestSplats, p.kills); s.bestStreak = M.max(s.bestStreak, p.best);
    s.xp += xp;
    while (s.xp >= SP.xpNeed(s.level)) { s.xp -= SP.xpNeed(s.level); s.level++; up++; }
    return { coins: coins, xp: xp, levels: up, record: rec };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SP;
  else root.SP = SP;
})(this);

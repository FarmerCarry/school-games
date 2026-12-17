/* ساحة الثعابين — the rules, with no drawing and no sound: a round arena, snakes that follow
 * their heads, food, boosting, crashes into bodies and the wall, bots with a little brain,
 * power orbs and golden food rushes. Runs in the browser (window.SA) and in Node. */
(function (root) {
  'use strict';
  var SA = {};
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, sqrt = Math.sqrt, min = Math.min, max = Math.max, abs = Math.abs, flr = Math.floor;
  var C = SA.C = {
    R: 1900, SP: 7, SPEED: 170, BOOST: 330, TURN: 4.6, START: 10, BOOST_MIN: 14, BOOST_COST: 7,
    FOOD_N: 760, ORBS: 6, BOT_MIN: 10, BOT_MAX: 16, SHIELD_START: 3, RUSH_EVERY: 38, RUSH_N: 26,
    CELL: 80, FCELL: 100
  };
  function wrap(a) { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; }
  SA.wrap = wrap;
  SA.radius = function (m) { return min(30, 9 + sqrt(m) * 0.55); };
  SA.points = function (m) { return flr(12 + sqrt(m) * 3.2 + m * 0.02); };
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  SA.rng = rng;

  SA.SKINS = [
    { id: 'lime', name: 'ليموني', colors: ['#8dff3a', '#4fd21a'] },
    { id: 'berry', name: 'فراولة', colors: ['#ff3b6b', '#ff9ab5'] },
    { id: 'wave', name: 'موجة', colors: ['#1fb3ff', '#8be6ff'] },
    { id: 'sunny', name: 'شمسي', colors: ['#ffd23f', '#ff9f1c'], req: ['games', 2] },
    { id: 'grape', name: 'عنب', colors: ['#9b5cff', '#d1b3ff'], req: ['bestLen', 100] },
    { id: 'candy', name: 'حلوى', colors: ['#ff5fb0', '#ffffff'], req: ['bestLen', 200] },
    { id: 'bee', name: 'نحلة', colors: ['#ffd400', '#ffd400', '#2e2a26'], req: ['totalKills', 3] },
    { id: 'melon', name: 'بطيخ', colors: ['#3fdc5a', '#1c8c3a'], req: ['totalFood', 800] },
    { id: 'tiger', name: 'نمر', colors: ['#ff8a00', '#ff8a00', '#2a1a10'], req: ['bestKills', 3] },
    { id: 'mint', name: 'نعناع', colors: ['#4dffc3', '#e9fff8'], req: ['games', 5] },
    { id: 'lava', name: 'حمم', colors: ['#ff2e00', '#ff7a00', '#ffd000'], req: ['bestLen', 400] },
    { id: 'ice', name: 'ثلجي', colors: ['#e6f8ff', '#8fd6ff'], req: ['bestTime', 180] },
    { id: 'panda', name: 'باندا', colors: ['#ffffff', '#2b2b33'], req: ['totalKills', 10] },
    { id: 'ladybug', name: 'دعسوقة', colors: ['#ff2a2a', '#ff2a2a', '#1c1010'], req: ['powerups', 6] },
    { id: 'rainbow', name: 'قوس قزح', colors: ['#ff4d4d', '#ffb84d', '#fff04d', '#4dff88', '#4db8ff', '#b84dff'], req: ['bestLen', 700] },
    { id: 'galaxy', name: 'مجرة', colors: ['#3a1580', '#5b27c2', '#ff6bf0'], req: ['bestRank', 1] },
    { id: 'neon', name: 'نيون', colors: ['#39ff14', '#ff2bd6'], req: ['totalFood', 4000] },
    { id: 'gold', name: 'ذهبي', colors: ['#ffd700', '#ffb300', '#fff0a0'], req: ['bestLen', 1200] },
    { id: 'king', name: 'ملك الساحة', colors: ['#7a1fff', '#7a1fff', '#ffcc00'], req: ['top1Time', 60] },
    { id: 'ghost', name: 'شبح لطيف', colors: ['#eef3ff', '#cfdcff'], req: ['totalKills', 30] },
    { id: 'dragon', name: 'تنين', colors: ['#00c26e', '#008a4d', '#ffcf33'], req: ['bestLen', 2000] }
  ];
  SA.EYES = [
    { id: 'round', name: 'عادية' }, { id: 'googly', name: 'مجنونة' }, { id: 'happy', name: 'سعيدة', req: ['games', 3] },
    { id: 'angry', name: 'غاضبة', req: ['totalKills', 5] }, { id: 'cool', name: 'نظارة', req: ['bestLen', 300] },
    { id: 'cyclops', name: 'عين واحدة', req: ['bestKills', 5] }, { id: 'star', name: 'نجوم', req: ['bestRank', 1] }
  ];
  SA.POWERS = [
    { id: 'magnet', name: 'مغناطيس!', color: '#ff4d6d', dur: 12 },
    { id: 'double', name: 'نمو مضاعف!', color: '#ffd23f', dur: 12 },
    { id: 'turbo', name: 'تسريع مجاني!', color: '#3ad7ff', dur: 8 },
    { id: 'shield', name: 'فقاعة حماية!', color: '#b06bff', dur: 15 }
  ];
  SA.BOT_NAMES = ['ملك المعكرونة', 'سير متلوّي', 'سباغيتي', 'دودة الكعك', 'بسكويت', 'زلزول', 'فطيرة', 'حلزون سريع', 'مخلل', 'كعكة',
    'قرقور', 'شوربة', 'بطاطس', 'نودلز', 'ملفوف', 'فلافل', 'مربّى', 'لولب', 'زيغ زاغ', 'كنافة', 'بلبول', 'نونو', 'شعيرية',
    'الكابتن لفّة', 'دودو', 'مشمش', 'فستق', 'قطايف', 'جيلي', 'بوبو', 'تفاحة', 'بقلاوة', 'سوسو', 'فشار', 'زعتر', 'كرواسون', 'بطبوط'];
  SA.PLAYER_NAMES = ['البطل', 'صاروخ', 'نمنم', 'البرق', 'الزعيم', 'نجمة', 'فهد', 'سهم', 'شهاب', 'دوّامة', 'النمر الصغير', 'كابتن', 'الإعصار', 'قمر', 'ماسة', 'بطوط الشجاع'];
  SA.FOOD_COLORS = ['#ff4d6d', '#ffb703', '#8aff3a', '#3ad7ff', '#b06bff', '#ff7ae0', '#ffe14d', '#4dffb8', '#ff8a3d', '#6d8bff'];

  // a requirement [stat, value] met by stats (bestRank: lower is better, 0 = never ranked)
  SA.reqMet = function (req, st) {
    if (!req) return true;
    var v = st[req[0]] || 0;
    return req[0] === 'bestRank' ? v > 0 && v <= req[1] : v >= req[1];
  };
  SA.reqProgress = function (req, st) {
    if (!req) return 1;
    if (req[0] === 'bestRank') return st.bestRank === 1 ? 1 : st.bestRank ? min(0.95, 1 / st.bestRank) : 0;
    return min(1, (st[req[0]] || 0) / req[1]);
  };

  /* ------------------------------------------------------------ the world */
  SA.world = function (seed, opt) {
    opt = opt || {};
    var W = { R: C.R, t: 0, rnd: rng(seed || 1), snakes: [], food: [], fgrid: {}, orbs: [], ev: [], player: null, hash: {},
      dial: opt.dial == null ? 0.4 : opt.dial, rushT: C.RUSH_EVERY * 0.6, rush: null, nextId: 1 };
    var nb = Math.round(C.BOT_MIN + (C.BOT_MAX - C.BOT_MIN) * W.dial);
    for (var i = 0; i < nb; i++) spawnBot(W, newSnake(W, SA.BOT_NAMES[flr(W.rnd() * SA.BOT_NAMES.length)], SA.SKINS[flr(W.rnd() * 12)].id, W.rnd() < 0.5 ? 'round' : 'googly', true), true);
    while (W.food.length < C.FOOD_N) addFood(W, randIn(W, 0.97), 1 + flr(W.rnd() * 3) * 0.5, null, 0);
    for (i = 0; i < C.ORBS; i++) addOrb(W);
    return W;
  };
  function randIn(W, k) { var a = W.rnd() * TAU, d = sqrt(W.rnd()) * W.R * (k || 0.9); return { x: cos(a) * d, y: sin(a) * d }; }
  function newSnake(W, name, skin, eyes, bot) {
    return { id: W.nextId++, name: name, skin: skin, eyes: eyes, bot: bot, alive: false, x: 0, y: 0, ang: 0, want: 0, mass: C.START, peak: C.START,
      r: SA.radius(C.START), xs: [], ys: [], travel: 0, boosting: false, protect: 0, pw: {}, kills: 0, food: 0, dropT: 0, brainT: 0, aggr: 0, respawn: 0,
      target: null, born: 0 };
  }
  SA.newSnake = newSnake;
  function place(W, s, x, y, ang, mass) {
    s.alive = true; s.x = x; s.y = y; s.ang = s.want = ang; s.mass = s.peak = mass; s.r = SA.radius(mass);
    s.xs.length = 0; s.ys.length = 0; s.travel = 0; s.boosting = false; s.pw = {}; s.kills = 0; s.food = 0; s.born = W.t;
    var n = SA.points(mass);
    for (var i = n; i >= 0; i--) { s.xs.push(x - cos(ang) * i * C.SP); s.ys.push(y - sin(ang) * i * C.SP); }
  }
  // the spot farthest from every snake among a few random tries
  SA.safeSpot = function (W, k) {
    var best = null, bestD = -1;
    for (var tries = 0; tries < 24; tries++) {
      var p = randIn(W, k || 0.75), d = 1e9;
      for (var i = 0; i < W.snakes.length; i++) {
        var o = W.snakes[i];
        if (!o.alive) continue;
        for (var j = 0; j < o.xs.length; j += 6) { var dx = o.xs[j] - p.x, dy = o.ys[j] - p.y; d = min(d, dx * dx + dy * dy); }
        var hx = o.x - p.x, hy = o.y - p.y; d = min(d, hx * hx + hy * hy);
      }
      if (d > bestD) { bestD = d; best = p; }
    }
    return best;
  };
  function spawnBot(W, s, first) {
    if (W.snakes.indexOf(s) < 0) W.snakes.push(s);
    var p = SA.safeSpot(W, 0.92), r = W.rnd();
    // most bots are small, a few are big
    var mass = r < 0.55 ? 10 + W.rnd() * 40 : r < 0.85 ? 50 + W.rnd() * 150 : 200 + W.rnd() * 500;
    if (!first) mass = min(mass, 120);
    place(W, s, p.x, p.y, W.rnd() * TAU, mass);
    s.aggr = W.rnd() * (0.3 + 0.7 * W.dial);
    s.protect = 1;
  }
  SA.spawnPlayer = function (W, name, skin, eyes) {
    var s = W.player;
    if (!s) { s = W.player = newSnake(W, name, skin, eyes, false); W.snakes.unshift(s); }
    s.name = name; s.skin = skin; s.eyes = eyes;
    var p = SA.safeSpot(W, 0.6);
    place(W, s, p.x, p.y, Math.atan2(-p.y, -p.x), C.START);
    s.protect = C.SHIELD_START;
    return s;
  };

  /* ------------------------------------------------------------ food and orbs */
  function fkey(x, y) { return flr(x / C.FCELL) + ',' + flr(y / C.FCELL); }
  function addFood(W, p, v, color, vx, vy) {
    var f = { x: p.x, y: p.y, v: v, c: color || SA.FOOD_COLORS[flr(W.rnd() * SA.FOOD_COLORS.length)], vx: vx || 0, vy: vy || 0, t: W.rnd() * 10, gold: color === 'gold' };
    W.food.push(f);
    var k = fkey(f.x, f.y); (W.fgrid[k] || (W.fgrid[k] = [])).push(f);
    return f;
  }
  SA.addFood = addFood;
  function removeFood(W, f) {
    f.gone = true;
    var k = fkey(f.x, f.y), b = W.fgrid[k];
    if (b) { var i = b.indexOf(f); if (i >= 0) b.splice(i, 1); }
  }
  function moveFood(W, f, x, y) {
    var k0 = fkey(f.x, f.y), k1 = fkey(x, y);
    f.x = x; f.y = y;
    if (k0 !== k1) { var b = W.fgrid[k0]; if (b) { var i = b.indexOf(f); if (i >= 0) b.splice(i, 1); } (W.fgrid[k1] || (W.fgrid[k1] = [])).push(f); }
  }
  function addOrb(W) { var p = randIn(W, 0.85); W.orbs.push({ x: p.x, y: p.y, type: flr(W.rnd() * SA.POWERS.length), t: 0 }); }
  SA.foodNear = function (W, x, y, rad, fn) {
    var c0 = flr((x - rad) / C.FCELL), c1 = flr((x + rad) / C.FCELL), r0 = flr((y - rad) / C.FCELL), r1 = flr((y + rad) / C.FCELL);
    for (var cx = c0; cx <= c1; cx++) for (var cy = r0; cy <= r1; cy++) {
      var b = W.fgrid[cx + ',' + cy];
      if (b) for (var i = b.length - 1; i >= 0; i--) fn(b[i]);
    }
  };

  /* ------------------------------------------------------------ the body hash */
  function hkey(x, y) { return flr(x / C.CELL) * 65536 + flr(y / C.CELL); }
  function buildHash(W) {
    var H = W.hash = {};
    for (var i = 0; i < W.snakes.length; i++) {
      var s = W.snakes[i];
      if (!s.alive) continue;
      var n = s.xs.length, from = max(0, n - SA.points(s.mass) - 1);
      for (var j = n - 4; j >= from; j -= 2) {
        var k = hkey(s.xs[j], s.ys[j]);
        (H[k] || (H[k] = [])).push(s, j);
      }
    }
  }
  // the snake whose body (not counting `self`) is within d of (x, y), or null
  function bodyAt(W, x, y, extra, self) {
    var cx = flr(x / C.CELL), cy = flr(y / C.CELL), H = W.hash;
    for (var a = cx - 1; a <= cx + 1; a++) for (var b = cy - 1; b <= cy + 1; b++) {
      var list = H[a * 65536 + b];
      if (!list) continue;
      for (var i = 0; i < list.length; i += 2) {
        var o = list[i];
        if (o === self || !o.alive) continue;
        var j = list[i + 1], dx = o.xs[j] - x, dy = o.ys[j] - y, d = o.r + extra;
        if (dx * dx + dy * dy < d * d) return o;
      }
    }
    return null;
  }
  SA.bodyAt = bodyAt;

  /* ------------------------------------------------------------ a tick */
  // input for the player: { want (angle), turn (-1, 0, 1 for keys), boost }
  SA.step = function (W, dt, input) {
    W.t += dt;
    buildHash(W);
    for (var i = 0; i < W.snakes.length; i++) {
      var s = W.snakes[i];
      if (!s.alive) {
        if (s.bot && (s.respawn -= dt) <= 0) spawnBot(W, s, false);
        continue;
      }
      if (s.bot) brain(W, s, dt);
      else if (input) {
        if (input.turn) s.want = s.ang + input.turn * 0.9;
        else if (input.want != null) s.want = input.want;
        s.boostWant = !!input.boost;
      }
      move(W, s, dt);
    }
    for (i = 0; i < W.snakes.length; i++) { s = W.snakes[i]; if (s.alive) { eat(W, s, dt); crash(W, s); } }
    // drifting food (from crashes) settles
    for (i = 0; i < W.food.length; i++) {
      var f = W.food[i];
      if (f.gone) { W.food.splice(i, 1); i--; continue; }
      if (f.vx || f.vy) {
        moveFood(W, f, f.x + f.vx * dt, f.y + f.vy * dt);
        f.vx *= 0.9; f.vy *= 0.9; if (abs(f.vx) + abs(f.vy) < 2) f.vx = f.vy = 0;
      }
    }
    while (W.food.length < C.FOOD_N) addFood(W, randIn(W, 0.97), 1 + flr(W.rnd() * 3) * 0.5, null, 0);
    while (W.orbs.length < C.ORBS) addOrb(W);
    // golden food rushes
    W.rushT -= dt;
    if (W.rushT <= 0) {
      W.rushT = C.RUSH_EVERY;
      var p = randIn(W, 0.7);
      W.rush = { x: p.x, y: p.y, t: 12 };
      for (var k = 0; k < C.RUSH_N; k++) { var a = W.rnd() * TAU, d = W.rnd() * 140; addFood(W, { x: p.x + cos(a) * d, y: p.y + sin(a) * d }, 4, 'gold'); }
      W.ev.push({ type: 'rush', x: p.x, y: p.y });
    }
    if (W.rush && (W.rush.t -= dt) <= 0) W.rush = null;
  };

  function move(W, s, dt) {
    var turbo = s.pw.turbo > 0;
    s.boosting = (s.boostWant && s.mass > C.BOOST_MIN) || turbo;
    var speed = s.boosting ? C.BOOST : C.SPEED;
    var rate = C.TURN * (1.15 - min(0.55, s.r / 60)) * (s.boosting ? 0.85 : 1);
    var d = wrap(s.want - s.ang), turn = max(-rate * dt, min(rate * dt, d));
    s.ang = wrap(s.ang + turn);
    var step = speed * dt;
    s.x += cos(s.ang) * step; s.y += sin(s.ang) * step;
    s.travel += step;
    while (s.travel >= C.SP) {
      s.travel -= C.SP;
      var back = s.travel;
      s.xs.push(s.x - cos(s.ang) * back); s.ys.push(s.y - sin(s.ang) * back);
    }
    var n = SA.points(s.mass) + 1;
    if (s.xs.length > n + 40) { s.xs.splice(0, s.xs.length - n); s.ys.splice(0, s.ys.length - n); }
    s.r += (SA.radius(s.mass) - s.r) * min(1, dt * 3);
    if (s.boosting && !turbo) {
      s.mass = max(C.BOOST_MIN - 1, s.mass - C.BOOST_COST * dt);
      s.dropT -= dt;
      if (s.dropT <= 0) {
        s.dropT = 0.14;
        var ti = s.xs.length - n; if (ti < 0) ti = 0;
        addFood(W, { x: s.xs[ti], y: s.ys[ti] }, C.BOOST_COST * 0.14 * 0.8, s.skin === 'gold' ? '#ffd700' : null);
      }
    }
    if (s.protect > 0) s.protect -= dt;
    for (var k in s.pw) if (s.pw[k] > 0) s.pw[k] -= dt;
  }
  SA.grow = function (s, dm) { s.mass = max(1, s.mass + dm); if (s.mass > s.peak) s.peak = s.mass; };
  function eat(W, s, dt) {
    var reach = s.r + 12, pull = s.pw.magnet > 0 ? 170 : 0;
    SA.foodNear(W, s.x, s.y, max(reach, pull), function (f) {
      if (f.gone) return;
      var dx = s.x - f.x, dy = s.y - f.y, dd = dx * dx + dy * dy;
      if (dd < reach * reach) {
        removeFood(W, f);
        var v = f.v * (s.pw.double > 0 ? 2 : 1);
        SA.grow(s, v); s.food += f.v;
        if (s === W.player) W.ev.push({ type: 'eat', gold: f.gold, v: v });
      } else if (pull && dd < pull * pull) {
        var d = sqrt(dd) || 1, sp = 420 * dt;
        moveFood(W, f, f.x + dx / d * sp, f.y + dy / d * sp);
      }
    });
    for (var i = W.orbs.length - 1; i >= 0; i--) {
      var o = W.orbs[i], ox = s.x - o.x, oy = s.y - o.y, rr = s.r + 22;
      if (ox * ox + oy * oy < rr * rr) {
        W.orbs.splice(i, 1);
        var P = SA.POWERS[o.type];
        s.pw[P.id] = P.dur;
        if (s === W.player) W.ev.push({ type: 'power', id: P.id, name: P.name });
      }
    }
  }
  function crash(W, s) {
    if (hypot(s.x, s.y) + s.r * 0.35 > W.R) {
      if (s.protect > 0 || s.pw.shield > 0) { var a = Math.atan2(s.y, s.x); s.x = cos(a) * (W.R - s.r); s.y = sin(a) * (W.R - s.r); s.ang = s.want = wrap(a + PI); if (s.pw.shield > 0 && s.protect <= 0) popShield(W, s); return; }
      return SA.kill(W, s, null, 'border');
    }
    var o = bodyAt(W, s.x, s.y, s.r * 0.55, s);
    if (!o) {
      // head to head: the smaller one pops
      for (var i = 0; i < W.snakes.length; i++) {
        var h = W.snakes[i];
        if (h === s || !h.alive || h.mass < s.mass) continue;
        var dx = h.x - s.x, dy = h.y - s.y, rr = (h.r + s.r) * 0.8;
        if (dx * dx + dy * dy < rr * rr) { o = h; break; }
      }
      if (!o) return;
    }
    if (s.protect > 0) return;
    if (s.pw.shield > 0) { popShield(W, s); s.ang = s.want = wrap(s.ang + PI * 0.8); s.protect = 0.8; return; }
    SA.kill(W, s, o, 'body');
  }
  function popShield(W, s) { s.pw.shield = 0; if (s === W.player) W.ev.push({ type: 'shield' }); }
  function hypot(x, y) { return sqrt(x * x + y * y); }
  SA.kill = function (W, s, killer, why) {
    if (!s.alive) return;
    s.alive = false;
    // the body bursts into food along its length
    var n = s.xs.length, drops = max(4, min(70, flr(n / 3))), each = s.mass * 0.6 / drops, color = SA.SKINS.filter(function (k) { return k.id === s.skin; })[0];
    for (var i = 0; i < drops; i++) {
      var j = flr(n - 1 - i * (n - 1) / drops), a = W.rnd() * TAU, sp = 30 + W.rnd() * 60;
      addFood(W, { x: s.xs[j] + (W.rnd() - 0.5) * s.r, y: s.ys[j] + (W.rnd() - 0.5) * s.r }, each, color ? color.colors[i % color.colors.length] : null, cos(a) * sp, sin(a) * sp);
    }
    if (killer && killer.alive) killer.kills++;
    W.ev.push({ type: 'die', snake: s, killer: killer, why: why, player: s === W.player, byPlayer: killer === W.player, x: s.x, y: s.y, mass: s.mass });
    if (s.bot) s.respawn = 2 + W.rnd() * 2;
  };

  /* ------------------------------------------------------------ bots */
  function danger(W, s, ang, dist) {
    var x = s.x + cos(ang) * dist, y = s.y + sin(ang) * dist;
    if (hypot(x, y) > W.R - s.r * 2) return 1;
    return bodyAt(W, x, y, s.r + 6, s) ? 1 : 0;
  }
  function brain(W, s, dt) {
    s.brainT -= dt;
    if (s.brainT > 0) return;
    s.brainT = 0.09 + 0.08 * (1 - W.dial) + W.rnd() * 0.05;
    var look = 50 + s.r * 3;
    // 1. steer away from walls and bodies ahead
    if (danger(W, s, s.ang, look) || danger(W, s, s.ang, look * 0.5)) {
      var best = s.ang, bestScore = -1;
      for (var k = 1; k <= 6; k++) {
        for (var sgn = -1; sgn <= 1; sgn += 2) {
          var a = wrap(s.ang + sgn * k * 0.45), sc = 2 - danger(W, s, a, look) - danger(W, s, a, look * 0.5) + W.rnd() * 0.1;
          if (sc > bestScore) { bestScore = sc; best = a; }
        }
        if (bestScore >= 2) break;
      }
      s.want = best; s.boostWant = false; s.target = null;
      return;
    }
    // 2. cut in front of the player when brave and big enough
    var p = W.player;
    if (p && p.alive && p.protect <= 0 && s.aggr > 0.35 && s.mass > p.mass * 0.6) {
      var dx = p.x - s.x, dy = p.y - s.y, d = hypot(dx, dy);
      if (d < 420) {
        var ahead = 90 + p.r * 3, tx = p.x + cos(p.ang) * ahead, ty = p.y + sin(p.ang) * ahead;
        s.want = Math.atan2(ty - s.y, tx - s.x);
        s.boostWant = d < 260 && s.mass > 40 && W.rnd() < s.aggr;
        return;
      }
    }
    // 3. go for the best food nearby
    var bx = 0, by = 0, bv = 0;
    SA.foodNear(W, s.x, s.y, 240, function (f) {
      var fx = f.x - s.x, fy = f.y - s.y, dd = fx * fx + fy * fy + 400, v = f.v / dd;
      if (v > bv) { bv = v; bx = f.x; by = f.y; }
    });
    if (bv > 0) { s.want = Math.atan2(by - s.y, bx - s.x); s.boostWant = bv > 4 / 6000 && s.mass > 30 && W.rnd() < 0.3; }
    else { s.want = wrap(s.ang + (W.rnd() - 0.5) * 1.2); s.boostWant = false; }
    if (W.rush && W.rnd() < 0.2 && hypot(W.rush.x - s.x, W.rush.y - s.y) < 900) s.want = Math.atan2(W.rush.y - s.y, W.rush.x - s.x);
  }

  /* ------------------------------------------------------------ the board */
  SA.rankOf = function (W, s) {
    var r = 1;
    for (var i = 0; i < W.snakes.length; i++) { var o = W.snakes[i]; if (o !== s && o.alive && o.mass > s.mass) r++; }
    return r;
  };
  SA.top = function (W, n) {
    return W.snakes.filter(function (s) { return s.alive; }).sort(function (a, b) { return b.mass - a.mass; }).slice(0, n);
  };

  /* ------------------------------------------------------------ stats */
  SA.STATS = { bestLen: 0, totalKills: 0, bestKills: 0, games: 0, totalFood: 0, bestTime: 0, bestRank: 0, powerups: 0, top1Time: 0 };
  SA.loadStats = function (raw) {
    var s = {};
    for (var k in SA.STATS) { var v = raw && raw[k]; s[k] = typeof v === 'number' && isFinite(v) && v >= 0 ? flr(v) : 0; }
    return s;
  };
  // folds a run's records into stats; `done` = what an earlier checkpoint of this run already added
  SA.merge = function (st, run, done) {
    var out = {};
    for (var k in st) out[k] = st[k];
    out.bestLen = max(out.bestLen, flr(run.peak));
    out.bestKills = max(out.bestKills, run.kills);
    out.bestTime = max(out.bestTime, flr(run.t));
    out.top1Time = max(out.top1Time, flr(run.top1));
    if (run.bestRank) out.bestRank = out.bestRank ? min(out.bestRank, run.bestRank) : run.bestRank;
    out.totalKills += run.kills - (done ? done.kills : 0);
    out.totalFood += flr(run.food) - (done ? done.food : 0);
    out.powerups += run.powerups - (done ? done.powerups : 0);
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SA;
  else root.SA = SA;
})(this);

/* كأس الترجيح — the rules: shots and saves, the keepers and kickers of five cup teams, a
 * shootout's order and early finish, scores, stars, coins, gloves and saves. No page, no
 * drawing, no Kit, its own seeded random numbers.
 *
 * The goal mouth is x -1..1 (left to right as the shooter sees it) and y 0..1 (ground to bar).
 * A shot aims at (x, y) with a power timing quality q 0..1 (1 = the ring was green): weak
 * shots are slow and drift, a perfect one is fast and true. The keeper reads the shot or
 * guesses, reacts, dives and saves when its gloves reach the ball before it crosses the line.
 * When the child keeps goal, the kicker shows a tell (a glance at its target) before the
 * run-up; later teams glance shorter and sometimes fake. */
(function (root) {
  'use strict';
  var PC = {}, M = Math;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  PC.clamp = clamp;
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
  PC.rng = rng;

  // the five cup teams: their keeper (skill 0..1), their kicker (aim, tell time, fakes, chips)
  PC.TEAMS = [
    { id: 'c1', stage: 'ثمن النهائي', name: 'نمور المدرسة', mascot: 'tiger', colors: ['#ff9f1a', '#1e272e'], keep: 0.25, aim: 0.55, tell: 0.75, fake: 0, chip: 0, stars: [300, 600, 900] },
    { id: 'c2', stage: 'ربع النهائي', name: 'قراصنة الميناء', mascot: 'pirate', colors: ['#ef4444', '#0f172a'], keep: 0.4, aim: 0.65, tell: 0.6, fake: 0.12, chip: 0.08, stars: [350, 700, 1000] },
    { id: 'c3', stage: 'نصف النهائي', name: 'نينجا السحاب', mascot: 'ninja', colors: ['#8b5cf6', '#00f5d4'], keep: 0.52, aim: 0.75, tell: 0.5, fake: 0.25, chip: 0.15, stars: [400, 750, 1100] },
    { id: 'c4', stage: 'مباراة القمّة', name: 'آليّو التيربو', mascot: 'mech', colors: ['#00bbf9', '#f72585'], keep: 0.64, aim: 0.82, tell: 0.42, fake: 0.35, chip: 0.18, stars: [450, 800, 1200] },
    { id: 'c5', stage: 'نهائي الكأس', name: 'أساطير الذهب', mascot: 'king', colors: ['#ffd32a', '#7c2d12'], keep: 0.75, aim: 0.88, tell: 0.36, fake: 0.45, chip: 0.22, stars: [500, 900, 1300] }
  ];
  PC.GLOVES = [
    { id: 'classic', name: 'قفاز البطولة', cost: 0, colors: ['#1dd1a1', '#ffd32a'] },
    { id: 'tiger', name: 'مخلب النمر', cost: 60, colors: ['#ff9f1a', '#1e272e'] },
    { id: 'cyber', name: 'قفاز النيون', cost: 120, colors: ['#00f5d4', '#f72585'] },
    { id: 'frost', name: 'قبضة الجليد', cost: 180, colors: ['#48dbfb', '#ffffff'] },
    { id: 'lava', name: 'قبضة البركان', cost: 260, colors: ['#ff4d4d', '#fffa65'] },
    { id: 'royal', name: 'القفاز الملكي', cost: 360, colors: ['#ffd32a', '#8b5cf6'] }
  ];
  PC.KICKS = 5;          // kicks each before sudden death
  PC.SUDDEN = 6;         // sudden-death pairs before the cup counts it as lost
  PC.RING = 1.1;         // seconds per power-ring cycle
  PC.REACH = 0.15;       // the child's glove reach standing
  PC.DIVE = 0.4;         // seconds a dive lasts
  PC.DIVE_REACH = 0.3;   // reach while diving
  PC.GOLDEN = 0.22;      // a dive this close before the ball arrives is a golden save

  /* ------------------------------------------------------------ the power ring */
  // t seconds since the ring started: its size 1 (big) .. 0 (on the ball), and the quality of a
  // kick taken now (1 inside the green, falling off on either side)
  PC.ring = function (t, speed) {
    var c = ((t * (speed || 1)) / PC.RING) % 1;
    return 1 - c;
  };
  PC.quality = function (size) {
    var d = M.abs(size - 0.18);
    return d < 0.07 ? 1 : clamp(1 - (d - 0.07) * 2.5, 0.15, 0.95);
  };

  /* ------------------------------------------------------------ a shot by the child */
  // the ball's flight time and where it really goes; r is a random function
  PC.shoot = function (aim, q, kind, team, r, opt) {
    opt = opt || {};
    var keep = opt.keep != null ? opt.keep : team.keep;
    var err = (1 - q) * 0.55;
    var x = aim.x + (r() - 0.5) * 2 * err, y = aim.y + (r() - 0.5) * 2 * err;
    if (kind === 'chip') { x = aim.x * 0.3; y = 0.62; }
    if (kind === 'fire') { x = aim.x; y = aim.y; }
    var T = kind === 'chip' ? 1.05 : kind === 'fire' ? 0.38 : 0.95 - 0.45 * q;
    var shot = { x: x, y: y, T: T, q: q, kind: kind, perfect: q >= 1 };
    // off target: over the bar, wide, or off the woodwork
    var ax = M.abs(x);
    if (y > 1.04 || ax > 1.04) { shot.result = 'miss'; shot.why = y > 1.04 ? 'over' : 'wide'; }
    else if (y > 0.96 || ax > 0.96) { shot.result = 'post'; }
    // the keeper: reads the shot (better keepers, weaker shots) or guesses a side
    // a perfect strike can't be read; a weak one is read more often by better keepers
    var read = q >= 1 || kind === 'chip' ? 0 : clamp(keep * 0.9 - q * 0.4, 0, 0.9);
    var kx, ky;
    if (r() < read) { kx = x + (r() - 0.5) * 0.3; ky = y + (r() - 0.5) * 0.3; }
    else { var side = r(); kx = side < 0.4 ? -0.62 : side < 0.8 ? 0.62 : 0; ky = 0.2 + r() * 0.6; }
    if (kind === 'chip' && r() < 0.2 + keep * 0.25) { kx = 0; ky = 0.5; } // a keeper that stays home
    kx = clamp(kx, -0.85, 0.85); ky = clamp(ky, 0.1, 0.9);
    // how far the keeper gets before the ball arrives
    var react = 0.22 - keep * 0.1, speed = 2 + keep * 1.6, travel = M.max(0, T - react) * speed;
    var dx = kx, dy = ky - 0.35, dist = M.sqrt(dx * dx + dy * dy), f = dist > 0 ? M.min(1, travel / dist) : 1;
    shot.keeper = { x: dx * f, y: 0.35 + dy * f, dive: kx < -0.3 ? -1 : kx > 0.3 ? 1 : 0 };
    if (!shot.result) {
      var reach = (0.2 + keep * 0.1) * (kind === 'fire' ? 0.35 : 1) * (y > 0.8 && ax > 0.7 ? 0.7 : 1);
      var ex = shot.keeper.x - x, ey = shot.keeper.y - y;
      shot.result = M.sqrt(ex * ex + ey * ey) < reach ? 'save' : 'goal';
    }
    shot.corner = shot.result === 'goal' && y > 0.7 && ax > 0.65;
    return shot;
  };

  /* ------------------------------------------------------------ a shot at the child */
  // the kicker looks at a zone before the run-up (look); the ball goes near it. A fake look
  // points at the other side first and switches late in the tell.
  PC.kick = function (team, r, n) {
    var chip = r() < team.chip && n > 0;
    var zones = [[-0.7, 0.25], [-0.7, 0.72], [0, 0.25], [0, 0.75], [0.7, 0.25], [0.7, 0.72]];
    var z = zones[M.floor(r() * zones.length)];
    var spread = 0.3 + team.aim * 0.3;    // better kickers hide the corner better
    var x = z[0] + (r() - 0.5) * spread, y = clamp(z[1] + (r() - 0.5) * spread * 0.8, 0.08, 0.92);
    var look = { x: z[0], y: z[1] };
    if (chip) { x = (r() - 0.5) * 0.3; y = 0.6; look = { x: r() < 0.5 ? -0.7 : 0.7, y: 0.3 }; }
    var fake = !chip && z[0] !== 0 && r() < team.fake;
    return {
      x: clamp(x, -0.9, 0.9), y: y, chip: chip,
      T: chip ? 1 : 0.78 - team.aim * 0.22,
      tell: team.tell, look: look,
      fake: fake ? { x: -z[0], y: z[1] } : null
    };
  };
  // where the gloves are and whether they stop a kick arriving now; dive = seconds since the
  // dive started (or -1)
  PC.stop = function (k, glove, diveAge) {
    var diving = diveAge >= 0 && diveAge <= PC.DIVE;
    var reach = diving ? PC.DIVE_REACH : PC.REACH;
    if (k.chip && !diving) reach *= 1.3;
    var dx = glove.x - k.x, dy = glove.y - k.y;
    var hit = M.sqrt(dx * dx + dy * dy) < reach;
    return { saved: hit, golden: hit && diving && diveAge <= PC.GOLDEN };
  };

  /* ------------------------------------------------------------ a shootout */
  // the order of kicks: you shoot, they shoot, five each, then pairs of sudden death
  PC.match = function (team, seed) {
    return { team: team, r: rng(seed || 1), you: [], them: [], turn: 'shoot', done: false, winner: null, score: 0, n: 0, golden: 0, perfects: 0, corners: 0, saves: 0 };
  };
  function goals(list) { var g = 0; for (var i = 0; i < list.length; i++) if (list[i]) g++; return g; }
  PC.goals = goals;
  // records one kick (true = scored) and moves the turn on; ends early when one side cannot catch up
  PC.record = function (m, side, scored) {
    m[side].push(!!scored);
    var a = goals(m.you), b = goals(m.them), na = m.you.length, nb = m.them.length;
    if (na <= PC.KICKS && nb <= PC.KICKS) {
      var leftA = PC.KICKS - na, leftB = PC.KICKS - nb;
      if (a > b + leftB) return finish(m, 'you');
      if (b > a + leftA) return finish(m, 'them');
      if (na === PC.KICKS && nb === PC.KICKS && a !== b) return finish(m, a > b ? 'you' : 'them');
    } else if (na === nb) {
      if (a !== b) return finish(m, a > b ? 'you' : 'them');
      if (na >= PC.KICKS + PC.SUDDEN) return finish(m, 'them');
    }
    m.turn = m.you.length > m.them.length ? 'keep' : 'shoot';
    return m;
  };
  function finish(m, w) { m.done = true; m.winner = w; return m; }
  PC.points = function (ev) {
    if (ev.type === 'goal') return 100 + (ev.perfect ? 50 : 0) + (ev.corner ? 50 : 0) + (ev.kind === 'chip' ? 50 : 0);
    if (ev.type === 'save') return 120 + (ev.golden ? 100 : 0);
    return 0;
  };
  PC.starsFor = function (team, score, won) { if (!won) return 0; var s = 1; if (score >= team.stars[1]) s = 2; if (score >= team.stars[2]) s = 3; return s; };
  PC.coinsFor = function (score, won) { return M.floor(score / 40) + (won ? 10 : 0); };

  /* ------------------------------------------------------------ saves */
  PC.newSave = function () {
    return { unlocked: 0, stars: [0, 0, 0, 0, 0], coins: 0, bestScore: 0, bestStreak: 0, ownedGloves: { classic: true }, equippedGlove: 'classic', tutDone: false, cups: 0 };
  };
  // the old game's save_v1 has the same fields; anything odd falls back
  PC.loadSave = function (raw) {
    var s = PC.newSave();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    var num = function (v) { return typeof v === 'number' && isFinite(v) && v > 0 ? M.floor(v) : 0; };
    s.unlocked = clamp(num(raw.unlocked), 0, PC.TEAMS.length - 1);
    if (Array.isArray(raw.stars)) for (var i = 0; i < PC.TEAMS.length; i++) {
      s.stars[i] = clamp(num(raw.stars[i]), 0, 3);
      if (s.stars[i] > 0 && i + 1 < PC.TEAMS.length) s.unlocked = M.max(s.unlocked, i + 1);
    }
    s.coins = num(raw.coins); s.bestScore = num(raw.bestScore); s.bestStreak = num(raw.bestStreak); s.cups = num(raw.cups);
    if (raw.ownedGloves && typeof raw.ownedGloves === 'object') PC.GLOVES.forEach(function (g) { if (raw.ownedGloves[g.id] === true) s.ownedGloves[g.id] = true; });
    s.ownedGloves.classic = true;
    s.equippedGlove = s.ownedGloves[raw.equippedGlove] ? raw.equippedGlove : 'classic';
    s.tutDone = raw.tutDone === true;
    return s;
  };
  PC.buyGlove = function (s, id) {
    var g = PC.GLOVES.filter(function (x) { return x.id === id; })[0];
    if (!g) return false;
    if (!s.ownedGloves[id]) { if (s.coins < g.cost) return false; s.coins -= g.cost; s.ownedGloves[id] = true; }
    s.equippedGlove = id;
    return true;
  };

  /* ------------------------------------------------------------ the endless striker */
  // keeper skill after n goals in a row, and how fast the ring turns
  PC.endless = function (n) { return { keep: M.min(0.9, 0.2 + n * 0.04), ring: 1 + M.min(0.8, n * 0.04) }; };

  if (typeof module !== 'undefined' && module.exports) module.exports = PC;
  else root.PC = PC;
})(this);

/* قفزة الإيقاع — the rules, with no drawing and no sound. Bloop runs to the right by itself;
 * the one button jumps (held, it jumps again on every landing). Levels are rows of short chunks
 * drawn as text, one beat = 4 cells, so every obstacle sits on the beat that the screen pulses to.
 * Units: 1 = one cell, y points up, the ground's top is y = 0. Runs in the browser and in Node.
 *
 * Chunk characters (top row first, the last row is the ground: '=' ground, '.' a pit):
 *   #  block          ^  thorn          v  hanging thorn     ,  small thorn
 *   Y  jump pad       o  air ring (press inside it to jump again)
 *   G  balloon portal (hold to float up, let go to sink)    J  back to running
 *   1 2 3 4  speed portals (slow .. very fast)              c  a hidden note (3 per level)
 *   F  a finish line (levels only) */
(function (root) {
  'use strict';
  var BD = {};
  var P = BD.PHYS = {
    W: 0.8, H: 0.8, G: 72, JV: 17.2, PADV: 23.5, RINGV: 17.5, MAXF: 26,
    GL_UP: 58, GL_G: 50, GL_MAX: 8.5, CEIL: 9,
    SPEEDS: [7, 8.4, 9.8, 11.2], SUB: 4, SNAP: 0.26, FALL: -4,
    RING_R: 1.0
  };
  var abs = Math.abs, min = Math.min, max = Math.max, flr = Math.floor;
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  BD.rng = rng;

  /* ------------------------------------------------------------ levels from chunks */
  BD.newLevel = function (def) {
    return { def: def || {}, len: 0, ground: [], grid: [], cols: [], objs: [], coins: 0, finish: 0, chunks: 0 };
  };
  function at(L, c) { return L.cols[c] || (L.cols[c] = []); }
  BD.addChunk = function (L, rows) {
    var h = rows.length - 1, w = 0, x = L.len, r, c;
    for (r = 0; r <= h; r++) w = max(w, rows[r].length);
    for (c = 0; c < w; c++) L.ground[x + c] = (rows[h][c] || '=') === '=' ? 1 : 0;
    for (r = 0; r < h; r++) {
      var rb = h - 1 - r, line = rows[r];
      for (c = 0; c < line.length; c++) {
        var ch = line[c], X = x + c, o = null;
        if (ch === '.' || ch === ' ') continue;
        if (ch === '#') { L.grid[X] = (L.grid[X] || 0) | (1 << rb); continue; }
        if (ch === '^') o = { t: 'thorn', dir: 1, h: 0.56 };
        else if (ch === 'v') o = { t: 'thorn', dir: -1, h: 0.56 };
        else if (ch === ',') o = { t: 'thorn', dir: 1, h: 0.3, small: 1 };
        else if (ch === 'Y') o = { t: 'pad' };
        else if (ch === 'o') o = { t: 'ring' };
        else if (ch === 'G' || ch === 'J') o = { t: 'portal', kind: ch };
        else if (ch >= '1' && ch <= '4') o = { t: 'speed', tier: +ch - 1 };
        else if (ch === 'c') o = { t: 'coin', idx: L.coins++ };
        else if (ch === 'F') { L.finish = X; continue; }
        if (!o) continue;
        o.c = X; o.r = rb; o.id = L.objs.length;
        L.objs.push(o); at(L, X).push(o);
      }
    }
    L.len += w; L.chunks++;
    return L;
  };
  // A level from its definition: { id, name, speed (tier), parts: [chunk names or raw chunks] }
  BD.build = function (def, lib) {
    var L = BD.newLevel(def);
    BD.addChunk(L, ['........', '========']); // a calm start
    def.parts.forEach(function (p) { BD.addChunk(L, typeof p === 'string' ? lib[p] : p); });
    BD.addChunk(L, ['F.......', '........'.replace(/\./g, '=')]);
    if (!L.finish) L.finish = L.len - 8;
    L.end = L.finish;
    return L;
  };

  function solid(L, c, r) {
    if (c < 0) return r < 0 && r >= -1;
    if (r === -1) return L.ground[c] !== 0;
    if (r < -1) return false;
    return !!((L.grid[c] || 0) & (1 << r));
  }
  BD.solid = solid;
  // does the box [x1,x2]×[y1,y2] touch a solid cell?
  function hits(L, x1, y1, x2, y2) {
    var c1 = flr(x1), c2 = flr(x2 - 1e-6), r1 = flr(y1), r2 = flr(y2 - 1e-6);
    for (var c = c1; c <= c2; c++) for (var r = r1; r <= r2; r++) if (solid(L, c, r)) return { c: c, r: r };
    return null;
  }

  /* ------------------------------------------------------------ an attempt */
  // opt from Kit.dda: f (how much smaller thorns are than they look), buf and coyote (ticks)
  BD.forgiving = function (level) {
    var k = 1 - max(0, min(1, level == null ? 0.4 : level));
    return { f: 0.03 + 0.09 * k, buf: Math.round(5 + 4 * k), coyote: Math.round(3 + 4 * k) };
  };
  BD.start = function (L, from) {
    var s = { x: 0, y: 0, vy: 0, mode: 'run', tier: L.def.speed == null ? 1 : L.def.speed, ground: true, air: 0,
      buf: 0, prev: false, used: {}, dead: false, won: false, t: 0, jumps: 0, coins: [], ev: [], ceil: false };
    if (from) for (var k in from) s[k] = from[k];
    return s;
  };
  BD.clone = function (s) {
    var o = {};
    for (var k in s) o[k] = s[k];
    o.used = {}; for (k in s.used) o.used[k] = 1;
    o.coins = s.coins.slice(); o.ev = [];
    return o;
  };
  function ev(s, e) { if (s.ev) s.ev.push(e); }
  function die(s, why) { if (!s.dead) { s.dead = true; ev(s, { type: 'die', why: why }); } }

  // one 1/60 s tick; hold = the button is down now
  BD.tick = function (L, s, hold, opt) {
    if (s.dead || s.won) return s;
    opt = opt || BD.forgiving(0.4);
    var press = hold && !s.prev;
    s.prev = hold;
    if (press) s.buf = opt.buf; else if (s.buf > 0) s.buf--;
    s.t += 1 / 60;
    var h = 1 / 60 / P.SUB;
    for (var i = 0; i < P.SUB && !s.dead && !s.won; i++) sub(L, s, hold, h, opt);
    return s;
  };

  function sub(L, s, hold, h, opt) {
    var v = P.SPEEDS[s.tier], W = P.W, H = P.H;
    // jumping (held: again on every landing)
    if (s.mode === 'run' && (s.ground || (!s.jumped && s.air > 0 && s.air <= opt.coyote * P.SUB)) && (hold || s.buf > 0)) {
      s.vy = P.JV; s.ground = false; s.jumped = true; s.buf = 0; s.jumps++;
      ev(s, { type: 'jump' });
    }
    // vertical
    var wasGround = s.ground, vy0 = s.vy;
    if (s.mode === 'run') s.vy = max(-P.MAXF, s.vy - P.G * h);
    else s.vy = max(-P.GL_MAX, min(P.GL_MAX, s.vy + (hold ? P.GL_UP : -P.GL_G) * h));
    var y0 = s.y;
    s.y += s.vy * h;
    s.ground = false;
    var hit = hits(L, s.x + 0.02, s.y, s.x + W - 0.02, s.y + H);
    if (hit) {
      if (s.vy <= 0 && y0 >= hit.r + 1 - P.SNAP) {
        s.y = hit.r + 1;
        if (!wasGround && vy0 < -6 && s.mode === 'run') ev(s, { type: 'land', power: min(1, -vy0 / P.MAXF) });
        s.vy = 0; s.ground = true; s.jumped = false; s.air = 0;
      } else if (s.vy > 0 && y0 + H <= hit.r + P.SNAP) {
        s.y = hit.r - H; s.vy = 0; ev(s, { type: 'bump' });
      } else return die(s, 'block');
    }
    if (s.mode === 'glide' && s.y + H > P.CEIL) { s.y = P.CEIL - H; s.vy = min(0, s.vy); }
    if (!s.ground) s.air += 1;
    if (s.y < P.FALL) return die(s, 'fall');
    // horizontal
    s.x += v * h;
    hit = hits(L, s.x, s.y + 0.04, s.x + W, s.y + H - 0.02);
    if (hit) {
      // a lip a little above the feet is stepped up onto, everything else is a crash
      if (hit.r + 1 - s.y <= P.SNAP && !hits(L, s.x, hit.r + 1, s.x + W, hit.r + 1 + H)) { s.y = hit.r + 1; s.vy = 0; s.ground = true; s.jumped = false; s.air = 0; }
      else return die(s, 'block');
    }
    // things
    var c1 = flr(s.x) - 1, c2 = flr(s.x + W) + 1;
    for (var c = c1; c <= c2; c++) {
      var list = L.cols[c];
      if (!list) continue;
      for (var k = 0; k < list.length; k++) touch(L, s, list[k], opt);
      if (s.dead) return;
    }
    if (L.end && s.x >= L.end) { s.won = true; ev(s, { type: 'win' }); }
  }

  function touch(L, s, o, opt) {
    var W = P.W, H = P.H, f = opt.f;
    if (o.t === 'thorn') {
      var x1 = o.c + 0.3 + f, x2 = o.c + 0.7 - f, y1, y2;
      if (o.dir > 0) { y1 = o.r; y2 = o.r + o.h - f; } else { y1 = o.r + 1 - o.h + f; y2 = o.r + 1; }
      if (s.x + W > x1 && s.x < x2 && s.y + H > y1 && s.y < y2) die(s, 'thorn');
      return;
    }
    if (s.used[o.id]) return;
    var cx = s.x + W / 2, cy = s.y + H / 2;
    if (o.t === 'pad') {
      if (s.mode === 'run' && cx > o.c && cx < o.c + 1 && s.y < o.r + 0.4 && s.vy <= 0.1) {
        s.used[o.id] = 1; s.vy = P.PADV; s.ground = false; s.jumped = true; s.buf = 0;
        ev(s, { type: 'pad', id: o.id });
      }
    } else if (o.t === 'ring') {
      var dx = cx - (o.c + 0.5), dy = cy - (o.r + 0.5);
      if (dx * dx + dy * dy < P.RING_R * P.RING_R && s.buf > 0 && s.mode === 'run') {
        s.used[o.id] = 1; s.vy = P.RINGV; s.buf = 0; s.ground = false; s.jumped = true;
        ev(s, { type: 'ring', id: o.id });
      }
    } else if (o.t === 'portal' || o.t === 'speed') {
      if (cx >= o.c + 0.5) {
        s.used[o.id] = 1;
        if (o.t === 'speed') { if (s.tier !== o.tier) { s.tier = o.tier; ev(s, { type: 'speed', tier: o.tier }); } }
        else {
          var m = o.kind === 'G' ? 'glide' : 'run';
          if (m !== s.mode) { s.mode = m; s.vy *= 0.4; ev(s, { type: 'mode', mode: m }); }
        }
      }
    } else if (o.t === 'coin') {
      var ddx = cx - (o.c + 0.5), ddy = cy - (o.r + 0.5);
      if (ddx * ddx + ddy * ddy < 0.9) { s.used[o.id] = 1; s.coins.push(o.idx); ev(s, { type: 'coin', idx: o.idx }); }
    }
  }

  BD.pct = function (L, s) { return L.end ? max(0, min(100, flr(s.x / L.end * 100))) : 0; };
  BD.beat = function (s) { return s.x / 4; };

  /* ------------------------------------------------------------ a bot */
  // Presses only when not pressing would crash within `look` ticks and pressing would not.
  // Good enough for the title screen's demo run (the tests use a full search instead).
  BD.bot = function (L, s, opt, look) {
    look = look || 54;
    function run(plan) {
      var t = BD.clone(s); t.ev = null;
      for (var i = 0; i < look && !t.dead && !t.won; i++) BD.tick(L, t, plan(i), opt);
      return t;
    }
    if (s.mode === 'glide') {
      // try a few hold patterns and keep the safe one that stays nearest the middle of the gap
      var best = null, bestScore = -1e9;
      [[0, 99], [99, 0], [6, 99], [12, 99], [99, 6], [99, 12], [4, 8], [8, 4]].forEach(function (pl) {
        var holdN = pl[0], relN = pl[1];
        var t = run(function (i) { return holdN === 99 ? i < relN ? false : true : relN === 99 ? i < holdN : (i % (holdN + relN)) < holdN; });
        var sc = t.dead ? -1000 + t.x : 100 - Math.abs(t.y - 4) - Math.abs(t.vy) * 0.1;
        if (sc > bestScore) { bestScore = sc; best = pl; }
      });
      var hN = best[0], rN = best[1];
      return hN === 99 ? rN === 0 : rN === 99 ? hN > 0 : true;
    }
    if (!run(function () { return false; }).dead) return false;
    return !run(function (i) { return i < 6; }).dead || !run(function (i) { return i < 14; }).dead;
  };

  /* ------------------------------------------------------------ endless remix */
  // Appends chunks from the library by difficulty: tier 0 easy .. 3 hard.
  BD.extend = function (L, lib, groups, R, level) {
    L.picks = (L.picks || 0) + 1;
    var d = min(3, flr(L.picks / 10 + level * 1.5));
    var pool = groups[0].slice();
    for (var i = 1; i <= d; i++) pool = pool.concat(groups[i]);
    var name = pool[flr(R() * pool.length)];
    BD.addChunk(L, lib[name]);
    BD.addChunk(L, lib.run4); // a beat of breathing room, so two chunks never collide
    // the pace steps up every 25 picks, twice
    if (L.picks % 25 === 0 && L.picks <= 50) BD.addChunk(L, lib[String(2 + L.picks / 25)]);
    return name;
  };

  /* ------------------------------------------------------------ saves */
  BD.newSave = function () {
    return { v: 2, best: {}, done: {}, coins: {}, unlocked: 1, endless: 0, attempts: 0, skin: 'bloop', hat: 'none', tut: false, seen: 0 };
  };
  function num(v) { return typeof v === 'number' && isFinite(v) && v >= 0 ? flr(v) : 0; }
  // Reads this game's save, or the old one (whose levels were different): finished old levels
  // keep the same number of levels open, and the attempt count carries over.
  BD.loadSave = function (raw, old, ids) {
    var s = BD.newSave();
    if (raw && typeof raw === 'object' && raw.v === 2) {
      ids.forEach(function (id) {
        if (raw.best && num(raw.best[id])) s.best[id] = min(100, num(raw.best[id]));
        if (raw.done && raw.done[id] === true) s.done[id] = true;
        if (raw.coins && Array.isArray(raw.coins[id])) s.coins[id] = raw.coins[id].filter(function (n, i, a) { return n === 0 || n === 1 || n === 2 ? a.indexOf(n) === i : false; });
      });
      s.unlocked = max(1, min(ids.length, num(raw.unlocked)));
      s.endless = num(raw.endless); s.attempts = num(raw.attempts);
      if (typeof raw.skin === 'string') s.skin = raw.skin;
      if (typeof raw.hat === 'string') s.hat = raw.hat;
      s.tut = raw.tut === true;
      s.seen = num(raw.seen);
    } else if (old && typeof old === 'object') {
      var doneN = old.done && typeof old.done === 'object' ? Object.keys(old.done).filter(function (k) { return old.done[k]; }).length : 0;
      s.unlocked = max(1, min(ids.length, doneN + 1));
      s.attempts = old.total && typeof old.total === 'object' ? num(old.total.attempts) : 0;
      s.tut = old.tut === 1 || s.attempts > 0;
    }
    return s;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BD;
  else root.BD = BD;
})(this);

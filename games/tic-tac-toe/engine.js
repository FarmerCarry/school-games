/* إكس أو — the rules and the computer players, with no page and no clock (UMD: the global TTT or
 * module.exports). A round is a plain object; play() returns a new one, so the computer can try
 * moves without touching the real board. Seats are 1 and 2; an empty square is 0.
 * Boards:
 *   classic  3×3, three in a row
 *   vanish   3×3, each side keeps only its three newest marks (the oldest fades), so no draw
 *   big      4×4, three in a row
 *   magic    4×4, three in a row, with magic squares: ⭐ gives another turn, 💣 wipes the
 *            other side's marks next to it (up, down, left, right)
 * A seeded random keeps a round repeatable; the page passes in the seeds. */
(function (root) {
  'use strict';
  var M = Math;
  var BOARDS = {
    classic: { size: 3, line: 3, keep: 0, magic: 0 },
    vanish: { size: 3, line: 3, keep: 3, magic: 0 },
    big: { size: 4, line: 3, keep: 0, magic: 0 },
    magic: { size: 4, line: 3, keep: 0, magic: 2 }
  };
  var KINDS = ['classic', 'vanish', 'big', 'magic'];
  var STAR = 1, BOMB = 2, MOVE_CAP = 60;

  // The journey: twelve opponents in three lands. slip: chance of a careless move; win / block:
  // chance to see a winning square or a square that stops the child's line; look: plays the best
  // move it can find (a full search on 3×3, two moves ahead on 4×4) instead of a good-looking one.
  var LANDS = [
    { id: 'beach', name: 'الشاطئ', color: '#ffd166' },
    { id: 'forest', name: 'الغابة', color: '#56d17c' },
    { id: 'volcano', name: 'البركان', color: '#ff7a59' }
  ];
  var BOTS = [
    { id: 'chick', face: '🐥', name: 'كتكوت', board: 'classic', slip: 0.85, win: 0.3, block: 0.1, look: 0, hints: true },
    { id: 'turtle', face: '🐢', name: 'سلحفاة', board: 'classic', slip: 0.7, win: 0.55, block: 0.25, look: 0, hints: true },
    { id: 'crab', face: '🦀', name: 'سلطعون', board: 'classic', slip: 0.55, win: 0.75, block: 0.45, look: 0 },
    { id: 'penguin', face: '🐧', name: 'بطريق', board: 'classic', slip: 0.42, win: 0.9, block: 0.6, look: 0.4 },
    { id: 'monkey', face: '🐒', name: 'قرد', board: 'vanish', slip: 0.55, win: 0.7, block: 0.4, look: 0 },
    { id: 'owl', face: '🦉', name: 'بومة', board: 'big', slip: 0.5, win: 0.8, block: 0.5, look: 0 },
    { id: 'fox', face: '🦊', name: 'ثعلب', board: 'vanish', slip: 0.42, win: 0.9, block: 0.6, look: 0.3 },
    { id: 'bear', face: '🐻', name: 'دبدوب', board: 'big', slip: 0.38, win: 0.9, block: 0.65, look: 0.3 },
    { id: 'frog', face: '🐸', name: 'ضفدع ساحر', board: 'magic', slip: 0.45, win: 0.85, block: 0.55, look: 0.2 },
    { id: 'robot', face: '🤖', name: 'روبو', board: 'magic', slip: 0.36, win: 0.95, block: 0.7, look: 0.4 },
    { id: 'dragon', face: '🐲', name: 'تنين', board: 'mix', slip: 0.33, win: 0.95, block: 0.72, look: 0.45 },
    { id: 'king', face: '🤴', name: 'الملك تاج', board: 'mix', slip: 0.3, win: 1, block: 0.78, look: 0.5 }
  ];
  BOTS.forEach(function (b, i) { b.land = M.floor(i / 4); });
  var WINS = 2, ROUNDS_CAP = 5;   // a match: first to two round wins, five rounds at most

  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6d2b79f5) >>> 0; var t = s; t = M.imul(t ^ (t >>> 15), t | 1); t ^= t + M.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  var lineCache = {};
  function lines(size, len) {
    var key = size + ':' + len;
    if (lineCache[key]) return lineCache[key];
    var out = [], dirs = [[1, 0], [0, 1], [1, 1], [-1, 1]];
    for (var r = 0; r < size; r++) for (var c = 0; c < size; c++) for (var d = 0; d < 4; d++) {
      var dc = dirs[d][0], dr = dirs[d][1], ec = c + dc * (len - 1), er = r + dr * (len - 1);
      if (ec < 0 || ec >= size || er >= size) continue;
      var l = [];
      for (var k = 0; k < len; k++) l.push((r + dr * k) * size + c + dc * k);
      out.push(l);
    }
    return (lineCache[key] = out);
  }

  /* ------------------------------------------------------------ a round */
  // kind: a board name; first: the seat that starts; seed: places the magic squares.
  function create(kind, first, seed) {
    if (!BOARDS[kind]) kind = 'classic';
    var b = BOARDS[kind], n = b.size * b.size, s = {
      kind: kind, size: b.size, line: b.line, keep: b.keep, cells: [], magic: [], order: { 1: [], 2: [] },
      turn: first === 2 ? 2 : 1, first: first === 2 ? 2 : 1, moves: 0, winner: 0, draw: false, win: null,
      last: -1, gone: -1, boom: [], extra: false
    };
    for (var i = 0; i < n; i++) { s.cells.push(0); s.magic.push(0); }
    if (b.magic) {
      var rnd = rng(seed || 1), free = [];
      for (i = 0; i < n; i++) free.push(i);
      for (var k = 0; k < b.magic * 2; k++) {
        var j = M.floor(rnd() * free.length), cell = free.splice(j, 1)[0];
        s.magic[cell] = k < b.magic ? STAR : BOMB;
      }
    }
    return s;
  }
  function clone(s) {
    return { kind: s.kind, size: s.size, line: s.line, keep: s.keep, cells: s.cells.slice(), magic: s.magic.slice(),
      order: { 1: s.order[1].slice(), 2: s.order[2].slice() }, turn: s.turn, first: s.first, moves: s.moves,
      winner: s.winner, draw: s.draw, win: s.win, last: s.last, gone: s.gone, boom: s.boom, extra: s.extra };
  }
  function over(s) { return s.winner !== 0 || s.draw; }
  function legal(s) {
    var out = [];
    if (over(s)) return out;
    for (var i = 0; i < s.cells.length; i++) if (!s.cells[i]) out.push(i);
    return out;
  }
  function lineOf(s, seat) {
    var ls = lines(s.size, s.line);
    for (var i = 0; i < ls.length; i++) {
      var l = ls[i], k = 0;
      while (k < l.length && s.cells[l[k]] === seat) k++;
      if (k === l.length) return l;
    }
    return null;
  }
  // The mark of `seat` that fades when it plays next (vanish board), or -1.
  function fading(s, seat) { return s.keep && !over(s) && s.order[seat].length >= s.keep ? s.order[seat][0] : -1; }
  function remove(s, i) {
    var seat = s.cells[i], q = s.order[seat], k = q.indexOf(i);
    if (k >= 0) q.splice(k, 1);
    s.cells[i] = 0;
  }
  // The round after the player to move takes square i, or null if it cannot.
  function play(s, i) {
    if (over(s) || i !== (i | 0) || i < 0 || i >= s.cells.length || s.cells[i]) return null;
    var n = clone(s), seat = n.turn, other = 3 - seat;
    n.gone = -1; n.boom = []; n.extra = false;
    if (n.keep && n.order[seat].length >= n.keep) { n.gone = n.order[seat][0]; remove(n, n.gone); }
    n.cells[i] = seat; n.order[seat].push(i);
    n.moves++; n.last = i;
    var magic = n.magic[i];
    if (magic) n.magic[i] = 0;
    if (magic === BOMB) {
      var r = M.floor(i / n.size), c = i % n.size, near = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
      for (var k = 0; k < 4; k++) {
        var rr = near[k][0], cc = near[k][1];
        if (rr < 0 || cc < 0 || rr >= n.size || cc >= n.size) continue;
        var j = rr * n.size + cc;
        if (n.cells[j] === other) { remove(n, j); n.boom.push(j); }
      }
    }
    var w = lineOf(n, seat);
    if (w) { n.winner = seat; n.win = w; return n; }
    if (n.moves >= MOVE_CAP || legal(n).length === 0) { n.draw = true; return n; }
    if (magic === STAR) n.extra = true;
    else n.turn = other;
    return n;
  }

  /* ------------------------------------------------------------ the computer */
  // A square where `seat` would make a line right now (vanishing and bombs included), or -1.
  function winning(s, seat) {
    var t = s.turn; s.turn = seat;
    var free = legal(s), found = -1;
    for (var i = 0; i < free.length && found < 0; i++) { var n = play(s, free[i]); if (n && n.winner === seat) found = free[i]; }
    s.turn = t;
    return found;
  }
  // How good the board looks for `seat`: open lines, two-in-a-lines, the middle.
  function value(s, seat) {
    if (s.winner) return s.winner === seat ? 1000 : -1000;
    if (s.draw) return 0;
    var ls = lines(s.size, s.line), v = 0, other = 3 - seat;
    for (var i = 0; i < ls.length; i++) {
      var mine = 0, theirs = 0;
      for (var k = 0; k < ls[i].length; k++) { var c = s.cells[ls[i][k]]; if (c === seat) mine++; else if (c === other) theirs++; }
      if (!theirs) v += mine === 2 ? 12 : mine;
      if (!mine) v -= theirs === 2 ? 14 : theirs;
    }
    return v;
  }
  // Full search on the classic board: +1 win, -1 loss for `seat` with perfect play from here.
  var memo = {};
  function solve(s, seat) {
    if (s.winner) return s.winner === seat ? 1 : -1;
    if (s.draw) return 0;
    var key = s.cells.join('') + s.turn + seat;
    if (memo[key] != null) return memo[key];
    var free = legal(s), best = s.turn === seat ? -2 : 2;
    for (var i = 0; i < free.length; i++) {
      var v = solve(play(s, free[i]), seat);
      best = s.turn === seat ? M.max(best, v) : M.min(best, v);
    }
    return (memo[key] = best);
  }
  // Looks two moves ahead: my move, then the reply that is worst for me.
  function lookAhead(s, seat, i) {
    var n = play(s, i);
    if (n.winner || n.draw) return value(n, seat);
    if (n.turn === seat) return value(n, seat) + 20;   // a star: another turn
    var free = legal(n), worst = 1e9;
    for (var k = 0; k < free.length; k++) { var v = value(play(n, free[k]), seat); if (v < worst) worst = v; }
    return worst;
  }
  // The computer's square. bot: { slip, win, block, look }; rnd: a random function.
  function botMove(s, bot, rnd) {
    var seat = s.turn, free = legal(s);
    if (!free.length) return -1;
    if (rnd() < bot.slip) return free[M.floor(rnd() * free.length)];
    var w = winning(s, seat);
    if (w >= 0 && rnd() < bot.win) return w;
    var b = winning(s, 3 - seat);
    if (b >= 0 && rnd() < bot.block) return b;
    var best = [], top = -1e9, smart = rnd() < bot.look;
    for (var i = 0; i < free.length; i++) {
      var c = free[i], v;
      if (smart && s.kind === 'classic') v = solve(play(s, c), seat) * 100;
      else if (smart) v = lookAhead(s, seat, c);
      else {
        var n = play(s, c);
        v = value(n, seat) + (s.magic[c] === STAR ? 8 : 0) + n.boom.length * 10;
      }
      v += rnd() * 3;   // so two equal squares are not always picked the same way
      if (v > top + 1e-9) { top = v; best = [c]; }
    }
    return best[0];
  }
  // A square that makes a line for the player now, or stops the computer's line (for hints).
  function hint(s) {
    var w = winning(s, s.turn);
    if (w >= 0) return { cell: w, kind: 'win' };
    var b = winning(s, 3 - s.turn);
    if (b >= 0) return { cell: b, kind: 'block' };
    return null;
  }

  /* ------------------------------------------------------------ a match */
  // The board of round k of a match against bot i (the last two change boards every round).
  function boardFor(i, k) { var b = BOTS[i].board; return b === 'mix' ? KINDS[(k + (i === 11 ? 1 : 0)) % 4] : b; }
  // A match after a round: wins: [_, mine, theirs], rounds played.
  function matchState(m) {
    var me = m.wins[1], them = m.wins[2];
    if (me >= WINS) return 'won';
    if (them >= WINS) return 'lost';
    if (m.rounds >= ROUNDS_CAP) return me > them ? 'won' : me < them ? 'lost' : 'tied';
    return 'on';
  }
  // Stars for a won match: none lost 3, one lost 2, otherwise 1.
  function starsFor(m) { return matchState(m) !== 'won' ? 0 : m.wins[2] === 0 ? 3 : m.wins[2] === 1 && m.wins[1] >= WINS ? 2 : 1; }

  // The speed challenge: classic board, a clock on every move, the computer gets sharper.
  function speedBot(streak) {
    return { slip: M.max(0.12, 0.75 - streak * 0.045), win: M.min(1, 0.6 + streak * 0.04), block: M.min(0.92, 0.2 + streak * 0.06), look: M.min(0.6, streak * 0.04) };
  }
  function speedClock(streak) { return M.max(2, 4 - streak * 0.15); }

  /* ------------------------------------------------------------ saves */
  var SKINS = [
    { id: 'xo', name: 'كلاسيك', need: 0 }, { id: 'star', name: 'نجوم', need: 3 }, { id: 'fruit', name: 'فواكه', need: 7 },
    { id: 'heart', name: 'قلوب', need: 12 }, { id: 'bolt', name: 'برق', need: 18 }, { id: 'paw', name: 'مخالب', need: 24 },
    { id: 'crown', name: 'تيجان', need: 30 }, { id: 'gem', name: 'جواهر', need: 36 }
  ];
  // Where each opponent of the first cup (six of them) sits on the new journey.
  var V1 = [0, 3, 5, 6, 10, 11], V1_SKINS = ['xo', 'star', 'fruit', 'heart', 'bolt', 'crown'];
  function int(v, lo, hi) { return typeof v === 'number' && v === v && v >= lo && v <= hi ? M.floor(v) : 0; }
  function newSave() { var z = []; for (var i = 0; i < BOTS.length; i++) z.push(0); return { v: 2, stars: z, skin: 'xo', rounds: 0, streak: 0, kept: [], hints: true }; }
  function total(s) { var t = 0; for (var i = 0; i < s.stars.length; i++) t += s.stars[i]; return t; }
  function owns(s, id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return total(s) >= SKINS[i].need || s.kept.indexOf(id) >= 0;
    return false;
  }
  // Reads this save or the first cup's ({ stars: 6 numbers, skin, rounds }); a skin chosen
  // there stays owned.
  function loadSave(raw) {
    var s = newSave();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    var stars = Array.isArray(raw.stars) ? raw.stars : [];
    if (raw.v === 2) for (var i = 0; i < BOTS.length; i++) s.stars[i] = int(stars[i], 0, 3);
    else for (var j = 0; j < V1.length; j++) s.stars[V1[j]] = int(stars[j], 0, 3);
    s.rounds = int(raw.rounds, 0, 1e7);
    s.streak = int(raw.streak, 0, 1e4);
    s.hints = raw.hints !== false;
    if (Array.isArray(raw.kept)) raw.kept.forEach(function (k) { if (typeof k === 'string' && SKINS.some(function (x) { return x.id === k; }) && s.kept.indexOf(k) < 0) s.kept.push(k); });
    if (raw.v !== 2 && V1_SKINS.indexOf(raw.skin) > 0) s.kept.push(raw.skin);
    if (typeof raw.skin === 'string' && owns(s, raw.skin)) s.skin = raw.skin;
    return s;
  }
  // An opponent can be played once the one before has been beaten (or it was beaten itself).
  function isOpen(s, i) { return i === 0 || s.stars[i - 1] > 0 || s.stars[i] > 0; }
  function next(s) { for (var i = 0; i < BOTS.length; i++) if (!s.stars[i]) return i; return BOTS.length - 1; }
  // A won match into the save; returns what changed.
  function record(s, i, stars) {
    var before = s.stars[i], t0 = total(s);
    s.stars[i] = M.max(before, stars);
    var t1 = total(s);
    return { stars: stars, newStars: s.stars[i] - before, opened: !before && stars > 0 && i + 1 < BOTS.length ? i + 1 : -1,
      skins: SKINS.filter(function (k) { return k.need > t0 && k.need <= t1; }).map(function (k) { return k.id; }) };
  }

  var api = {
    BOARDS: BOARDS, KINDS: KINDS, BOTS: BOTS, LANDS: LANDS, SKINS: SKINS, STAR: STAR, BOMB: BOMB, WINS: WINS, ROUNDS_CAP: ROUNDS_CAP, V1: V1,
    rng: rng, lines: lines, create: create, play: play, legal: legal, over: over, fading: fading, winning: winning, hint: hint,
    botMove: botMove, solve: solve, boardFor: boardFor, matchState: matchState, starsFor: starsFor, speedBot: speedBot, speedClock: speedClock,
    newSave: newSave, loadSave: loadSave, total: total, owns: owns, isOpen: isOpen, next: next, record: record
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TTT = api;
})(this);

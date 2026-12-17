/* إكس أو — pure rules and computer players (no DOM, no Kit).
 * Boards: classic 3×3, «المتلاشية» (each side keeps only its 3 newest marks, so it never
 * ends in a draw) and «الكبيرة» (4×4, three in a row). Seats are 1 and 2; 0 is empty. */
(function (root) {
  'use strict';

  var BOARDS = {
    classic: { size: 3, line: 3, keep: 0, cap: 9 },
    vanish: { size: 3, line: 3, keep: 3, cap: 40 },
    big: { size: 4, line: 3, keep: 0, cap: 16 }
  };

  // The cup: six opponents, each beatable. slip: chance of a careless move;
  // win/block: chance to see an immediate win or an immediate threat.
  var BOTS = [
    { id: 'chick', name: 'كتكوت', title: 'الكتكوت النعسان', color: '#ffd23f', board: 'classic', slip: 0.9, win: 0.35, block: 0.12 },
    { id: 'cat', name: 'ميمي', title: 'القطة ميمي', color: '#ff9f43', board: 'classic', slip: 0.62, win: 0.65, block: 0.35 },
    { id: 'robot', name: 'روبو', title: 'روبو العجيب', color: '#4dd0ff', board: 'big', slip: 0.6, win: 0.7, block: 0.45 },
    { id: 'ghost', name: 'شبشب', title: 'الشبح شبشب', color: '#b69cff', board: 'vanish', slip: 0.55, win: 0.75, block: 0.5 },
    { id: 'dragon', name: 'زعزوع', title: 'التنين زعزوع', color: '#4fd17a', board: 'big', slip: 0.45, win: 0.85, block: 0.6 },
    { id: 'king', name: 'تاج', title: 'الملك تاج', color: '#ff5c8a', board: 'mix', slip: 0.38, win: 0.9, block: 0.68 }
  ];
  var MIX = ['classic', 'vanish', 'big'];
  var WINS_TO_TAKE = 3;

  var lineCache = {};
  function lines(size, len) {
    var key = size + ':' + len;
    if (lineCache[key]) return lineCache[key];
    var out = [], dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        for (var d = 0; d < dirs.length; d++) {
          var dc = dirs[d][0], dr = dirs[d][1], er = r + dr * (len - 1), ec = c + dc * (len - 1);
          if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
          var l = [];
          for (var k = 0; k < len; k++) l.push((r + dr * k) * size + c + dc * k);
          out.push(l);
        }
      }
    }
    return (lineCache[key] = out);
  }

  function boardKind(kind) { return BOARDS[kind] ? kind : 'classic'; }

  function create(kind, starter) {
    kind = boardKind(kind);
    var b = BOARDS[kind], n = b.size * b.size, cells = [];
    for (var i = 0; i < n; i++) cells.push(0);
    return { kind: kind, size: b.size, len: b.line, keep: b.keep, cap: b.cap, cells: cells,
      turn: starter === 2 ? 2 : 1, starter: starter === 2 ? 2 : 1, moves: 0, winner: 0, draw: false,
      win: null, queues: { 1: [], 2: [] }, gone: -1, last: -1 };
  }

  function clone(s) {
    return { kind: s.kind, size: s.size, len: s.len, keep: s.keep, cap: s.cap, cells: s.cells.slice(),
      turn: s.turn, starter: s.starter, moves: s.moves, winner: s.winner, draw: s.draw, win: s.win ? s.win.slice() : null,
      queues: { 1: s.queues[1].slice(), 2: s.queues[2].slice() }, gone: s.gone, last: s.last };
  }

  function findWin(s, seat) {
    var ls = lines(s.size, s.len);
    for (var i = 0; i < ls.length; i++) {
      var l = ls[i], ok = true;
      for (var k = 0; k < l.length; k++) if (s.cells[l[k]] !== seat) { ok = false; break; }
      if (ok) return l;
    }
    return null;
  }

  function finished(s) { return s.winner !== 0 || s.draw; }
  function legal(s) {
    var out = [];
    if (finished(s)) return out;
    for (var i = 0; i < s.cells.length; i++) if (s.cells[i] === 0) out.push(i);
    return out;
  }
  // The mark that vanishes when `seat` plays next (vanish boards only), or -1.
  function nextToVanish(s, seat) {
    if (!s.keep || finished(s)) return -1;
    var q = s.queues[seat];
    return q.length >= s.keep ? q[0] : -1;
  }

  function play(s, idx) {
    if (finished(s) || idx < 0 || idx >= s.cells.length || s.cells[idx] !== 0 || idx !== (idx | 0)) return null;
    var n = clone(s), seat = n.turn;
    n.gone = -1;
    if (n.keep && n.queues[seat].length >= n.keep) {
      n.gone = n.queues[seat].shift();
      n.cells[n.gone] = 0;
    }
    n.cells[idx] = seat;
    n.queues[seat].push(idx);
    n.moves++;
    n.last = idx;
    var w = findWin(n, seat);
    if (w) { n.winner = seat; n.win = w; }
    else if (n.moves >= n.cap || (!n.keep && n.moves >= n.cells.length)) n.draw = true;
    else n.turn = 3 - seat;
    return n;
  }

  /* ------------------------------------------------------------ the AI */
  function immediate(s, seat) {
    // A square that completes a line for `seat` right now (respecting vanishing).
    var save = s.turn;
    s.turn = seat;
    var free = legal(s), found = -1;
    for (var i = 0; i < free.length && found < 0; i++) {
      var n = play(s, free[i]);
      if (n && n.winner === seat) found = free[i];
    }
    s.turn = save;
    return found;
  }

  function heuristic(s, seat) {
    var ls = lines(s.size, s.len), score = 0, other = 3 - seat;
    for (var i = 0; i < ls.length; i++) {
      var mine = 0, theirs = 0, l = ls[i];
      for (var k = 0; k < l.length; k++) {
        var v = s.cells[l[k]];
        if (v === seat) mine++; else if (v === other) theirs++;
      }
      if (mine && !theirs) score += mine * mine;
      else if (theirs && !mine) score -= theirs * theirs;
    }
    // Centre squares are worth a little.
    var c = (s.size - 1) / 2;
    for (var j = 0; j < s.cells.length; j++) {
      if (!s.cells[j]) continue;
      var d = Math.abs(j % s.size - c) + Math.abs(Math.floor(j / s.size) - c);
      score += (s.cells[j] === seat ? 1 : -1) * (s.size - d) * 0.1;
    }
    return score;
  }

  function search(s, seat, depth, alpha, beta) {
    if (s.winner) return s.winner === seat ? 1000 + depth : -1000 - depth;
    if (s.draw) return 0;
    if (depth <= 0) return heuristic(s, seat);
    var free = order(s), maximizing = s.turn === seat, best = maximizing ? -Infinity : Infinity;
    for (var i = 0; i < free.length; i++) {
      var v = search(play(s, free[i]), seat, depth - 1, alpha, beta);
      if (maximizing) { if (v > best) best = v; if (best > alpha) alpha = best; }
      else { if (v < best) best = v; if (best < beta) beta = best; }
      if (beta <= alpha) break;
    }
    return best;
  }
  function order(s) {
    var free = legal(s), c = (s.size - 1) / 2;
    free.sort(function (a, b) {
      var da = Math.abs(a % s.size - c) + Math.abs(Math.floor(a / s.size) - c);
      var db = Math.abs(b % s.size - c) + Math.abs(Math.floor(b / s.size) - c);
      return da - db;
    });
    return free;
  }
  function depthFor(s) {
    if (s.kind === 'classic') return 9;
    if (s.kind === 'vanish') return 6;
    return legal(s).length > 10 ? 3 : 5;
  }
  function perfect(s) {
    var seat = s.turn, free = order(s), best = -Infinity, picks = [];
    var depth = depthFor(s);
    for (var i = 0; i < free.length; i++) {
      var v = search(play(s, free[i]), seat, depth - 1, -Infinity, Infinity);
      if (v > best + 1e-9) { best = v; picks = [free[i]]; }
      else if (Math.abs(v - best) <= 1e-9) picks.push(free[i]);
    }
    return { picks: picks, value: best };
  }

  // bot: { slip, win, block }; ease 0..1 makes it sloppier (the child's adaptive difficulty).
  function botMove(s, bot, rng, ease) {
    rng = rng || Math.random;
    ease = ease > 0 ? Math.min(1, ease) : 0;
    var free = legal(s);
    if (!free.length) return -1;
    var seat = s.turn;
    var slip = Math.min(0.92, (bot.slip || 0) + ease * 0.25);
    var winChance = Math.max(0.2, (bot.win == null ? 1 : bot.win) - ease * 0.3);
    var blockChance = Math.max(0.1, (bot.block == null ? 1 : bot.block) - ease * 0.35);
    var w = immediate(s, seat);
    if (w >= 0 && rng() < winChance) return w;
    var b = immediate(s, 3 - seat);
    if (b >= 0 && rng() < blockChance) return b;
    if (rng() < slip) {
      // A careless move, but never one that hands over an obvious line when the bot just
      // chose to block: pick any free square.
      return free[Math.floor(rng() * free.length) % free.length];
    }
    var p = perfect(s).picks;
    return p[Math.floor(rng() * p.length) % p.length];
  }

  // A seeded random generator for tests and replays.
  function rng(seed) {
    var t = (seed >>> 0) || 1;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The board kind a bot uses for round `round` (1-based) of a match.
  function boardFor(bot, round) {
    if (!bot) return 'classic';
    if (bot.board === 'mix') return MIX[(Math.max(1, round) - 1) % MIX.length];
    return boardKind(bot.board);
  }

  /* -------------------------------------------------------- the cup save */
  var SKINS = [
    { id: 'xo', name: 'كلاسيك', need: 0 },
    { id: 'star', name: 'نجوم', need: 3 },
    { id: 'fruit', name: 'فواكه', need: 6 },
    { id: 'heart', name: 'قلوب', need: 9 },
    { id: 'bolt', name: 'برق', need: 13 },
    { id: 'crown', name: 'تيجان', need: 18 }
  ];
  function loadSave(raw) {
    var s = { stars: [0, 0, 0, 0, 0, 0], skin: 'xo', rounds: 0 };
    if (!raw || typeof raw !== 'object') return s;
    if (Array.isArray(raw.stars)) {
      for (var i = 0; i < BOTS.length; i++) {
        var v = raw.stars[i];
        s.stars[i] = typeof v === 'number' && v >= 0 && v <= 3 ? Math.floor(v) : 0;
      }
    }
    if (typeof raw.rounds === 'number' && raw.rounds >= 0 && raw.rounds < 1e7) s.rounds = Math.floor(raw.rounds);
    if (typeof raw.skin === 'string' && skinUnlocked(s, raw.skin)) s.skin = raw.skin;
    return s;
  }
  function totalStars(save) {
    var t = 0;
    for (var i = 0; i < save.stars.length; i++) t += save.stars[i] || 0;
    return t;
  }
  function unlockedBots(save) {
    // The first bot is always open; each match won opens the next.
    var n = 1;
    for (var i = 0; i < BOTS.length - 1; i++) if ((save.stars[i] || 0) > 0) n = i + 2;
    return Math.min(BOTS.length, n);
  }
  function nextBot(save) {
    for (var i = 0; i < BOTS.length; i++) if (!(save.stars[i] > 0)) return i;
    return BOTS.length - 1;
  }
  function skinUnlocked(save, id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return totalStars(save) >= SKINS[i].need;
    return false;
  }
  function starsFor(lost) { return lost <= 0 ? 3 : lost === 1 ? 2 : 1; }

  var api = {
    BOARDS: BOARDS, BOTS: BOTS, SKINS: SKINS, WINS_TO_TAKE: WINS_TO_TAKE,
    lines: lines, create: create, play: play, legal: legal, finished: finished, findWin: findWin,
    nextToVanish: nextToVanish, immediate: immediate, perfect: perfect, botMove: botMove, rng: rng,
    boardFor: boardFor, loadSave: loadSave, totalStars: totalStars, unlockedBots: unlockedBots,
    nextBot: nextBot, skinUnlocked: skinUnlocked, starsFor: starsFor
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TTT = api;
})(this);

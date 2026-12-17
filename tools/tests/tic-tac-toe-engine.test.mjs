// إكس أو's pure rules in Node: wins in every direction on 3×3 and 4×4, draws, the vanishing
// board (3 marks each, never a draw), legal moves, the cup bots (they take wins and blocks but
// stay beatable), the board each opponent uses, and saves that ignore corrupt values.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const T = require('../../games/tic-tac-toe/engine.js');
const seq = (kind, moves, starter) => moves.reduce((s, m) => { const n = T.play(s, m); assert.ok(n, `move ${m} is legal`); return n; }, T.create(kind, starter));

test('classic board: rows, columns and both diagonals win for either seat', () => {
  for (const [moves, seat, line] of [
    [[0, 3, 1, 4, 2], 1, [0, 1, 2]], [[0, 1, 3, 2, 6], 1, [0, 3, 6]], [[0, 1, 4, 2, 8], 1, [0, 4, 8]],
    [[0, 2, 1, 4, 5, 6], 2, [2, 4, 6]], [[0, 3, 1, 4, 8, 5], 2, [3, 4, 5]]
  ]) {
    const s = seq('classic', moves);
    assert.equal(s.winner, seat);
    assert.deepEqual([...s.win].sort(), line);
    assert.deepEqual(T.legal(s), [], 'a finished board has no moves');
    assert.equal(T.play(s, s.cells.indexOf(0)), null, 'no move after a win');
  }
});

test('classic board: a full board without a line is a draw, occupied squares are refused', () => {
  const draw = seq('classic', [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(draw.draw, true);
  assert.equal(draw.winner, 0);
  const one = seq('classic', [4]);
  assert.equal(T.play(one, 4), null);
  assert.equal(T.play(one, 9), null);
  assert.equal(T.play(one, -1), null);
  assert.equal(T.play(one, 1.5), null);
  assert.equal(one.turn, 2);
  assert.equal(seq('classic', [], 2).turn, 2, 'the second seat can start');
});

test('big board is 4×4 and three in a row wins, including off-centre diagonals', () => {
  const s = T.create('big');
  assert.equal(s.cells.length, 16);
  assert.equal(T.lines(4, 3).length, 24);
  const diag = seq('big', [1, 0, 6, 3, 11]);
  assert.equal(diag.winner, 1);
  assert.deepEqual(diag.win, [1, 6, 11]);
  const anti = seq('big', [0, 3, 1, 6, 15, 9]);
  assert.equal(anti.winner, 2);
});

test('vanishing board keeps three marks per side, removes the oldest and never draws', () => {
  let s = seq('vanish', [0, 4, 8, 2, 6]);
  assert.deepEqual(s.queues[1], [0, 8, 6]);
  assert.equal(T.nextToVanish(s, 2), -1, 'two marks: nothing fades yet');
  s = T.play(s, 3);
  assert.equal(T.nextToVanish(s, 1), 0, 'the oldest mark of the side to move fades');
  s = T.play(s, 1);
  assert.equal(s.gone, 0);
  assert.equal(s.cells[0], 0, 'the oldest mark vanished');
  assert.deepEqual(s.queues[1], [8, 6, 1]);
  // Play a long game of bots: it must end with a winner or the move cap, never a full-board draw.
  const r = T.rng(5);
  for (let g = 0; g < 40; g++) {
    let v = T.create('vanish', g % 2 ? 2 : 1);
    while (!T.finished(v)) v = T.play(v, T.botMove(v, T.BOTS[3], r, 0));
    assert.ok(v.winner || v.moves >= v.cap);
    assert.ok(v.cells.filter(Boolean).length <= 6);
  }
  // A mark that vanishes on the winning move cannot be part of the line.
  const w = seq('vanish', [0, 3, 1, 4, 6, 5]);
  assert.equal(w.winner, 2);
});

test('the perfect player never loses classic tic-tac-toe', () => {
  const r = T.rng(11);
  for (let g = 0; g < 60; g++) {
    let s = T.create('classic', g % 2 ? 2 : 1);
    while (!T.finished(s)) {
      const free = T.legal(s);
      const m = s.turn === 2 ? T.perfect(s).picks[0] : free[Math.floor(r() * free.length)];
      s = T.play(s, m);
    }
    assert.notEqual(s.winner, 1, 'random play never beats perfect play');
  }
});

test('every cup bot takes an open win and blocks most of the time, and every bot is beatable', () => {
  const r = T.rng(3);
  // Seat 2 to move with an open line (6, 7, _) and seat 1 threatening (0, 1, _).
  const s = seq('classic', [0, 6, 1, 7, 4], 1);
  for (const bot of T.BOTS.slice(1)) {
    let takes = 0;
    for (let i = 0; i < 200; i++) if (T.botMove(s, bot, r, 0) === 8) takes++;
    assert.ok(takes / 200 >= bot.win * 0.85, `${bot.id} takes its win (${takes}/200)`);
  }
  // A child who wins and blocks most of the time, and otherwise plays loosely, beats each bot often.
  const kid = (st, rr) => {
    const w = T.immediate(st, st.turn); if (w >= 0 && rr() < 0.85) return w;
    const b = T.immediate(st, 3 - st.turn); if (b >= 0 && rr() < 0.7) return b;
    if (rr() < 0.4) { const p = T.perfect(st).picks; return p[Math.floor(rr() * p.length)]; }
    const f = T.legal(st); return f[Math.floor(rr() * f.length)];
  };
  let lastShare = 1;
  T.BOTS.forEach((bot, i) => {
    let won = 0, lost = 0;
    for (let g = 0; g < 160; g++) {
      let st = T.create(T.boardFor(bot, g + 1), g % 2 ? 2 : 1);
      while (!T.finished(st)) st = T.play(st, st.turn === 1 ? kid(st, r) : T.botMove(st, bot, r, 0));
      if (st.winner === 1) won++; else if (st.winner === 2) lost++;
    }
    const share = won / Math.max(1, won + lost);
    assert.ok(share >= 0.3, `${bot.id}: the child wins ${Math.round(share * 100)}% of decided rounds`);
    if (i === 0) assert.ok(share >= 0.7, 'the first opponent is gentle');
    assert.ok(share <= lastShare + 0.12, `${bot.id} is not easier than the one before`);
    lastShare = share;
  });
  // Easing (the child's adaptive difficulty) makes the strongest bot sloppier.
  const king = T.BOTS[5], threat = seq('classic', [0, 4, 1]);
  let blocks = 0, blocksEased = 0;
  for (let i = 0; i < 400; i++) { if (T.botMove(threat, king, r, 0) === 2) blocks++; if (T.botMove(threat, king, r, 1) === 2) blocksEased++; }
  assert.ok(blocksEased < blocks - 40, `an eased bot blocks less (${blocksEased} < ${blocks})`);
});

test('each opponent has its board; the king changes board every round', () => {
  assert.deepEqual(T.BOTS.map(b => T.boardFor(b, 1)), ['classic', 'classic', 'big', 'vanish', 'big', 'classic']);
  assert.deepEqual([1, 2, 3, 4].map(n => T.boardFor(T.BOTS[5], n)), ['classic', 'vanish', 'big', 'classic']);
  assert.equal(T.boardFor(null, 1), 'classic');
  for (const bot of T.BOTS) assert.ok(bot.name && bot.title && /^#/.test(bot.color));
  // A bot move on the big board is quick enough for an old PC.
  const t0 = Date.now();
  T.botMove(T.create('big', 2), { slip: 0, win: 1, block: 1 }, T.rng(1), 0);
  assert.ok(Date.now() - t0 < 400, 'big-board search stays fast');
});

test('saves: stars per opponent, unlocks, skins by stars, and corrupt values are ignored', () => {
  assert.deepEqual(T.loadSave(null), { stars: [0, 0, 0, 0, 0, 0], skin: 'xo', rounds: 0 });
  const bad = T.loadSave({ stars: [9, -1, 'x', 2.6, null, 3], skin: 'crown', rounds: -4 });
  assert.deepEqual(bad.stars, [0, 0, 0, 2, 0, 3]);
  assert.equal(bad.skin, 'xo', 'a skin needs enough stars');
  assert.equal(bad.rounds, 0);
  const s = T.loadSave({ stars: [3, 2, 0, 0, 0, 0], skin: 'star', rounds: 12 });
  assert.equal(T.totalStars(s), 5);
  assert.equal(s.skin, 'star');
  assert.equal(T.unlockedBots(s), 3);
  assert.equal(T.nextBot(s), 2);
  assert.equal(T.skinUnlocked(s, 'fruit'), false);
  assert.equal(T.unlockedBots(T.loadSave({ stars: [3, 3, 3, 3, 3, 3] })), 6);
  assert.equal(T.nextBot(T.loadSave({ stars: [3, 3, 3, 3, 3, 3] })), 5, 'a finished cup replays the king');
  assert.deepEqual([0, 1, 2].map(T.starsFor), [3, 2, 1]);
});

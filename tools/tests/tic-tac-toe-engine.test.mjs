// إكس أو's rules and computer players in Node: lines in every direction on 3×3 and 4×4, draws,
// refused moves, the vanishing board, the magic board (stars give another turn, bombs wipe the
// other side's neighbours), the computer taking wins and blocks, every opponent beatable by a
// careful child and the first by a random one, matches and stars, the speed challenge, and saves
// (the first cup's included).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const T = require('../../games/tic-tac-toe/engine.js');
const src = readFileSync(new URL('../../games/tic-tac-toe/engine.js', import.meta.url), 'utf8');
const seq = (kind, moves, first = 1, seed = 1) => moves.reduce((s, m) => { const n = T.play(s, m); assert.ok(n, `move ${m} is legal`); return n; }, T.create(kind, first, seed));
const plain = kind => { const s = T.create(kind, 1, 1); s.magic.fill(0); return s; };
const KIDS = {
  random: { slip: 1, win: 0, block: 0, look: 0 },
  casual: { slip: 0.35, win: 0.85, block: 0.6, look: 0 },
  careful: { slip: 0.1, win: 0.95, block: 0.85, look: 0.2 }
};
function playMatch(bi, kid, rnd) {
  const m = { wins: [0, 0, 0], rounds: 0 };
  let first = 1;
  while (T.matchState(m) === 'on') {
    let s = T.create(T.boardFor(bi, m.rounds), first, (rnd() * 1e9) | 0);
    while (!T.over(s)) s = T.play(s, T.botMove(s, s.turn === 1 ? kid : T.BOTS[bi], rnd));
    if (s.winner) m.wins[s.winner]++;
    m.rounds++; first = 3 - first;
  }
  return T.matchState(m);
}

test('the rules never touch the page, the clock or Math.random', () => {
  for (const word of ['Math.random', 'document.', 'window.', 'Kit.', 'Date.']) assert.equal(src.includes(word), false, word);
});

test('lines: rows, columns and both diagonals win on 3×3; any three in a row win on 4×4', () => {
  for (const [moves, seat, line] of [
    [[0, 3, 1, 4, 2], 1, [0, 1, 2]], [[0, 1, 3, 2, 6], 1, [0, 3, 6]], [[0, 1, 4, 2, 8], 1, [0, 4, 8]],
    [[0, 2, 1, 4, 5, 6], 2, [2, 4, 6]], [[0, 3, 1, 4, 8, 5], 2, [3, 4, 5]]
  ]) {
    const s = seq('classic', moves);
    assert.equal(s.winner, seat);
    assert.deepEqual([...s.win].sort((a, b) => a - b), line);
    assert.deepEqual(T.legal(s), [], 'a finished round has no moves');
    assert.equal(T.play(s, s.cells.indexOf(0)), null);
  }
  const big = [[5, 0, 6, 1, 7], [1, 0, 6, 2, 11], [2, 0, 5, 3, 8], [15, 0, 10, 1, 5]];
  for (const moves of big) {
    let s = plain('big');
    for (const m of moves) s = T.play(s, m);
    assert.equal(s.winner, 1, 'three in a row on 4×4: ' + moves);
  }
  assert.equal(T.lines(4, 3).length, 24);
  assert.equal(T.lines(3, 3).length, 8);
});

test('a full board without a line is a draw; taken squares, bad numbers and finished rounds are refused', () => {
  const draw = seq('classic', [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(draw.draw, true);
  assert.equal(draw.winner, 0);
  const one = seq('classic', [4]);
  for (const bad of [4, -1, 9, 1.5, NaN, '3']) assert.equal(T.play(one, bad), null, String(bad));
  assert.equal(one.turn, 2);
  assert.equal(T.create('nope', 2).kind, 'classic');
  assert.equal(T.create('classic', 2).turn, 2, 'the second seat can start');
});

test('the vanishing board: the oldest mark fades when a fourth is played, so it never fills up', () => {
  let s = seq('vanish', [0, 4, 1, 8, 6, 7]);
  assert.equal(T.fading(s, 1), 0, 'mark 0 fades next');
  s = T.play(s, 5);
  assert.equal(s.gone, 0);
  assert.equal(s.cells[0], 0);
  assert.deepEqual(s.order[1], [1, 6, 5]);
  // a line needs the three newest marks
  s = seq('vanish', [0, 3, 1, 2, 4, 6, 7]);
  assert.equal(s.winner, 1, '0 fades and 1, 4, 7 make the line');
  assert.equal(s.cells[0], 0);
  // two random players never draw on it within a long game
  const rnd = T.rng(4);
  for (let k = 0; k < 50; k++) {
    let v = T.create('vanish', 1, 1);
    while (!T.over(v)) v = T.play(v, T.botMove(v, KIDS.random, rnd));
    assert.ok(v.winner || v.moves >= 60);
    assert.ok(v.cells.filter(Boolean).length <= 6);
  }
});

test('the magic board: two stars and two bombs; a star gives another turn, a bomb wipes the neighbours of the other side', () => {
  const s = T.create('magic', 1, 77);
  assert.equal(s.magic.filter(m => m === T.STAR).length, 2);
  assert.equal(s.magic.filter(m => m === T.BOMB).length, 2);
  assert.deepEqual(T.create('magic', 1, 77).magic, s.magic, 'the same seed places them the same way');
  // a star
  const star = plain('magic'); star.magic[5] = T.STAR;
  const a = T.play(star, 5);
  assert.equal(a.extra, true);
  assert.equal(a.turn, 1, 'the same player goes again');
  assert.equal(a.magic[5], 0, 'a magic square works once');
  // a bomb
  let b = plain('magic'); b.magic[5] = T.BOMB;
  for (const m of [0, 1, 15, 4, 12, 6, 3, 9]) b = T.play(b, m);   // seat 2 holds 1, 4, 6, 9 around 5
  assert.equal(b.winner, 0);
  assert.equal(b.turn, 1);
  b.cells[2] = 2; b.order[2].push(2);   // a diagonal neighbour that stays
  const c = T.play(b, 5);
  assert.deepEqual([...c.boom].sort((x, y) => x - y), [1, 4, 6, 9]);
  for (const i of [1, 4, 6, 9]) assert.equal(c.cells[i], 0);
  assert.equal(c.cells[2], 2, 'diagonals are safe');
  assert.equal(c.turn, 2);
  // a bomb that opens a line still lets the bomber win only by its own line
  let d = plain('magic'); d.magic[2] = T.BOMB;
  for (const m of [0, 3, 1]) d = T.play(d, m);
  assert.equal(d.turn, 2);
  d = T.play(d, 2);
  assert.equal(d.winner, 0, 'seat 2 has no line');
  assert.equal(d.cells[1], 0, 'the bomb wiped the mark next to it');
});

test('the computer takes a win, blocks a line, and a careless one plays anywhere', () => {
  const sharp = { slip: 0, win: 1, block: 1, look: 0 };
  const rnd = T.rng(9);
  let s = seq('classic', [0, 4, 1, 3]);   // seat 1 to move would win at 2; it is seat 1's turn
  assert.equal(T.botMove(s, sharp, rnd), 2);
  s = seq('classic', [0, 4, 1]);           // seat 2 must block at 2
  assert.equal(T.botMove(s, sharp, rnd), 2);
  s = seq('classic', [0, 4, 8, 3, 6]);     // seat 2 can win at 5 and must block at 7: winning comes first
  assert.equal(T.botMove(s, sharp, rnd), 5);
  assert.equal(T.solve(T.create('classic', 1, 1), 1), 0, 'perfect play from an empty board is a draw');
  const picks = new Set();
  for (let k = 0; k < 60; k++) picks.add(T.botMove(T.create('classic', 2, 1), KIDS.random, rnd));
  assert.ok(picks.size >= 7, 'a careless player uses the whole board');
  assert.deepEqual(T.hint(seq('classic', [0, 4, 1, 3])), { cell: 2, kind: 'win' });
  assert.deepEqual(T.hint(seq('classic', [4, 0, 8, 1])), { cell: 2, kind: 'block' });
});

test('every opponent can be beaten: a careful child wins most matches, a casual one some, a random one the first', () => {
  const rnd = T.rng(2024);
  const rate = (bi, kid) => { let w = 0; for (let n = 0; n < 120; n++) if (playMatch(bi, kid, rnd) === 'won') w++; return w / 120; };
  const careful = T.BOTS.map((_, i) => rate(i, KIDS.careful));
  const casual = T.BOTS.map((_, i) => rate(i, KIDS.casual));
  careful.forEach((r, i) => assert.ok(r >= 0.65, `careful vs ${T.BOTS[i].id}: ${r}`));
  casual.forEach((r, i) => assert.ok(r >= 0.25, `casual vs ${T.BOTS[i].id}: ${r}`));
  assert.ok(casual[0] > casual[11] + 0.3, 'the journey gets harder: ' + casual.map(r => r.toFixed(2)));
  assert.ok(rate(0, KIDS.random) >= 0.25, 'a child clicking anywhere can still beat the chick');
});

test('the journey: 12 opponents in 3 lands, each land with its boards, the last two change board every round', () => {
  assert.equal(T.BOTS.length, 12);
  assert.equal(new Set(T.BOTS.map(b => b.id)).size, 12);
  assert.deepEqual(T.BOTS.map(b => b.land), [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2]);
  assert.ok(T.BOTS.slice(0, 4).every((_, i) => T.boardFor(i, 0) === 'classic'));
  assert.deepEqual(new Set(T.BOTS.slice(4, 8).map((_, i) => T.boardFor(i + 4, 0))), new Set(['vanish', 'big']));
  assert.equal(T.boardFor(8, 0), 'magic');
  for (const i of [10, 11]) assert.deepEqual(new Set([0, 1, 2, 3].map(k => T.boardFor(i, k))), new Set(T.KINDS), 'mix uses all four');
  assert.ok(T.BOTS.every(b => b.slip > 0.2), 'nobody is perfect');
  assert.deepEqual(T.BOTS.filter(b => b.hints).map(b => b.id), ['chick', 'turtle']);
});

test('matches: first to two, five rounds at most; stars for a clean win', () => {
  const m = (a, b, r) => ({ wins: [0, a, b], rounds: r });
  assert.equal(T.matchState(m(1, 1, 2)), 'on');
  assert.equal(T.matchState(m(2, 1, 3)), 'won');
  assert.equal(T.matchState(m(0, 2, 2)), 'lost');
  assert.equal(T.matchState(m(1, 0, 5)), 'won', 'ahead after five rounds');
  assert.equal(T.matchState(m(1, 1, 5)), 'tied');
  assert.equal(T.starsFor(m(2, 0, 2)), 3);
  assert.equal(T.starsFor(m(2, 1, 3)), 2);
  assert.equal(T.starsFor(m(1, 0, 5)), 3);
  assert.equal(T.starsFor(m(0, 2, 2)), 0);
});

test('the speed challenge: the computer gets sharper and the clock shorter, never below two seconds', () => {
  const a = T.speedBot(0), b = T.speedBot(8), c = T.speedBot(100);
  assert.ok(a.slip > b.slip && b.slip >= c.slip && c.slip >= 0.1);
  assert.ok(a.block < b.block);
  assert.equal(T.speedClock(0), 4);
  assert.ok(T.speedClock(5) < 4);
  assert.equal(T.speedClock(100), 2);
});

test('saves: new, broken, round trip, and the first cup keeps every star and the chosen marks', () => {
  const fresh = T.newSave();
  assert.equal(fresh.stars.length, 12);
  assert.equal(T.total(fresh), 0);
  for (const junk of [null, 5, 'x', [], { stars: 'no', skin: 'gem', rounds: -3, streak: 'a' }]) {
    const s = T.loadSave(junk);
    assert.equal(T.total(s), 0);
    assert.equal(s.skin, 'xo');
    assert.equal(s.rounds, 0);
    assert.equal(s.streak, 0);
  }
  const old = T.loadSave({ stars: [3, 2, 1, 3, 0, 0], skin: 'bolt', rounds: 41 });
  assert.equal(T.total(old), 9, 'every star kept');
  assert.deepEqual(T.V1.map(i => old.stars[i]), [3, 2, 1, 3, 0, 0]);
  assert.equal(old.skin, 'bolt', 'the old pick stays although 9 stars would not open it now');
  assert.equal(T.owns(old, 'bolt'), true);
  assert.equal(T.owns(old, 'paw'), false);
  assert.equal(old.rounds, 41);
  for (const i of [0, 1, 3, 4, 5, 6, 7]) assert.equal(T.isOpen(old, i), true, 'open: ' + i);
  assert.equal(T.isOpen(old, 8), false);
  assert.equal(T.next(old), 1, 'the first opponent not yet beaten');
  const again = T.loadSave(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(again, old);
  const s = T.newSave();
  let r = T.record(s, 0, 2);
  assert.deepEqual([r.newStars, r.opened], [2, 1]);
  r = T.record(s, 0, 3);
  assert.deepEqual([r.newStars, r.opened, r.skins], [1, -1, ['star']]);
  r = T.record(s, 0, 1);
  assert.equal(s.stars[0], 3, 'a worse win keeps the stars');
  assert.equal(T.isOpen(s, 1), true);
  assert.equal(T.isOpen(s, 2), false);
});

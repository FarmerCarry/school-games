// كأس الترجيح rules without a browser: the power ring, shots against the five keepers, kicks
// at the child and the gloves, the shootout's order with early finishes and sudden death,
// points, stars and coins, gloves, the striker challenge, and old saves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const PC = require('../../games/penalty-cup/engine.js');
const source = fs.readFileSync(new URL('../../games/penalty-cup/engine.js', import.meta.url), 'utf8');

test('the engine is pure: no Math.random, no DOM, and the same seed gives the same kicks', () => {
  assert.doesNotMatch(source, /Math\.random|document\.|window\.|Kit\./);
  const a = PC.rng(5), b = PC.rng(5);
  const ka = PC.kick(PC.TEAMS[2], a, 1), kb = PC.kick(PC.TEAMS[2], b, 1);
  assert.deepEqual(ka, kb);
});

test('the power ring shrinks to the ball and back; green near the ball is a perfect strike', () => {
  assert.equal(PC.ring(0), 1);
  const green = (1 - 0.18) * PC.RING;
  assert.ok(Math.abs(PC.ring(green) - 0.18) < 1e-9);
  assert.equal(PC.quality(PC.ring(green)), 1);
  assert.ok(PC.quality(0.6) < 0.3, 'a big ring is a weak, wild kick');
  assert.ok(PC.quality(0.35) < 1 && PC.quality(0.35) > PC.quality(0.6));
  assert.ok(Math.abs(PC.ring(green / 2, 2) - 0.18) < 1e-9, 'a faster ring reaches green sooner');
});

test('a perfect strike in the top corner beats every keeper far more often than a weak one in the middle', () => {
  const r = PC.rng(11);
  for (const team of PC.TEAMS) {
    let perfect = 0, weak = 0;
    for (let i = 0; i < 2000; i++) {
      if (PC.shoot({ x: i % 2 ? 0.72 : -0.72, y: 0.78 }, 1, 'normal', team, r).result === 'goal') perfect++;
      if (PC.shoot({ x: 0, y: 0.4 }, PC.quality(0.6), 'normal', team, r).result === 'goal') weak++;
    }
    assert.ok(perfect / 2000 > 0.75, `${team.id}: perfect corners score (${perfect / 2000})`);
    assert.ok(perfect > weak, `${team.id}: a weak middle shot is saved more`);
  }
  // later keepers save more weak shots
  let first = 0, last = 0;
  for (let i = 0; i < 3000; i++) {
    if (PC.shoot({ x: 0.3, y: 0.5 }, PC.quality(0.35), 'normal', PC.TEAMS[0], r).result === 'save') first++;
    if (PC.shoot({ x: 0.3, y: 0.5 }, PC.quality(0.35), 'normal', PC.TEAMS[4], r).result === 'save') last++;
  }
  assert.ok(last > first * 1.5, `the final's keeper is better (${first} vs ${last})`);
});

test('aiming off the goal misses or hits the post; the fire shot goes exactly where aimed', () => {
  const r = PC.rng(3), t = PC.TEAMS[0];
  const over = PC.shoot({ x: 0, y: 1.15 }, 1, 'normal', t, r);
  assert.equal(over.result, 'miss'); assert.equal(over.why, 'over');
  assert.equal(PC.shoot({ x: 1.12, y: 0.5 }, 1, 'normal', t, r).why, 'wide');
  assert.equal(PC.shoot({ x: 0.99, y: 0.5 }, 1, 'normal', t, r).result, 'post');
  const fire = PC.shoot({ x: 0.5, y: 0.6 }, 0.2, 'fire', t, r);
  assert.deepEqual([fire.x, fire.y], [0.5, 0.6]);
  assert.ok(fire.T < 0.45, 'the fire shot is fast');
  const chip = PC.shoot({ x: 0.8, y: 0.2 }, 0.8, 'chip', t, r);
  assert.ok(chip.T > 1 && chip.y > 0.5, 'the chip floats into the middle');
});

test('kicks at the child: the look points at the corner; gloves there and a dive on time save it', () => {
  const r = PC.rng(21);
  let read = 0, idle = 0, early = 0, golden = 0;
  for (let i = 0; i < 2000; i++) {
    const k = PC.kick(PC.TEAMS[0], r, 1);
    assert.ok(Math.abs(k.x - k.look.x) < 0.5 || k.chip, 'the ball goes near the look');
    if (PC.stop(k, { x: k.look.x, y: k.look.y }, 0.15).saved) read++;
    if (PC.stop(k, { x: 0, y: 0.4 }, -1).saved) idle++;
    if (PC.stop(k, { x: k.look.x, y: k.look.y }, PC.DIVE + 0.1).saved) early++;
    if (PC.stop(k, { x: k.x, y: k.y }, 0.1).golden) golden++;
  }
  assert.ok(read / 2000 > 0.8, `reading the look and diving saves most (${read / 2000})`);
  assert.ok(idle / 2000 < 0.25, `standing still saves few (${idle / 2000})`);
  assert.ok(early < read, 'a dive long before the ball arrives is wasted');
  assert.equal(golden, 2000, 'a late dive right on the ball is golden');
  assert.equal(PC.stop({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, 0.3).golden, false, 'golden needs a late dive');
});

test('later teams fake the look and kick faster', () => {
  const r = PC.rng(8);
  let fakes1 = 0, fakes5 = 0;
  for (let i = 0; i < 2000; i++) {
    if (PC.kick(PC.TEAMS[0], r, 1).fake) fakes1++;
    const k = PC.kick(PC.TEAMS[4], r, 1);
    if (k.fake) { fakes5++; assert.equal(k.fake.x, -k.look.x, 'a fake looks at the other side'); }
  }
  assert.equal(fakes1, 0);
  assert.ok(fakes5 > 400);
  assert.ok(PC.kick(PC.TEAMS[4], r, 1).T < PC.kick(PC.TEAMS[0], r, 1).T);
});

test('the shootout: you shoot first, turns alternate, it ends as soon as one side cannot catch up', () => {
  const m = PC.match(PC.TEAMS[0], 1);
  assert.equal(m.turn, 'shoot');
  PC.record(m, 'you', true); assert.equal(m.turn, 'keep');
  PC.record(m, 'them', false); assert.equal(m.turn, 'shoot');
  for (let i = 0; i < 2; i++) { PC.record(m, 'you', true); PC.record(m, 'them', false); }
  assert.equal(m.done, true, '3-0 after three each: they cannot reach 3 with two left');
  assert.equal(m.winner, 'you');
  const l = PC.match(PC.TEAMS[0], 1);
  for (let i = 0; i < 3; i++) { PC.record(l, 'you', false); if (!l.done) PC.record(l, 'them', true); }
  assert.equal(l.winner, 'them');
});

test('a tie after five goes to sudden death, decided by the first pair that differs', () => {
  const m = PC.match(PC.TEAMS[0], 1);
  for (let i = 0; i < 5; i++) { PC.record(m, 'you', true); PC.record(m, 'them', true); }
  assert.equal(m.done, false);
  PC.record(m, 'you', true); assert.equal(m.done, false, 'their reply is still to come');
  PC.record(m, 'them', false);
  assert.deepEqual([m.done, m.winner], [true, 'you']);
  const n = PC.match(PC.TEAMS[0], 1);
  for (let i = 0; i < PC.KICKS + PC.SUDDEN; i++) { PC.record(n, 'you', true); PC.record(n, 'them', true); }
  assert.equal(n.done, true, 'an endless tie stops');
});

test('points, stars and coins', () => {
  assert.equal(PC.points({ type: 'goal' }), 100);
  assert.equal(PC.points({ type: 'goal', perfect: true, corner: true }), 200);
  assert.equal(PC.points({ type: 'save', golden: true }), 220);
  assert.equal(PC.points({ type: 'miss' }), 0);
  const t = PC.TEAMS[0];
  assert.equal(PC.starsFor(t, 9999, false), 0);
  assert.equal(PC.starsFor(t, 0, true), 1);
  assert.equal(PC.starsFor(t, t.stars[2], true), 3);
  assert.ok(PC.coinsFor(800, true) > PC.coinsFor(800, false));
});

test('gloves cost coins once and can be worn again for free', () => {
  const s = PC.newSave();
  assert.equal(PC.buyGlove(s, 'tiger'), false);
  s.coins = 100;
  assert.equal(PC.buyGlove(s, 'tiger'), true);
  assert.deepEqual([s.coins, s.equippedGlove, s.ownedGloves.tiger], [40, 'tiger', true]);
  assert.equal(PC.buyGlove(s, 'classic'), true);
  assert.equal(PC.buyGlove(s, 'tiger'), true);
  assert.equal(s.coins, 40);
  assert.equal(PC.buyGlove(s, 'nope'), false);
});

test('the striker challenge gets harder with every goal', () => {
  assert.ok(PC.endless(10).keep > PC.endless(0).keep);
  assert.ok(PC.endless(10).ring > PC.endless(0).ring);
  assert.ok(PC.endless(500).keep <= 0.9);
});

test('the old game\'s save_v1 loads; odd or damaged values fall back', () => {
  const old = { unlocked: 2, stars: [3, 2, 0, 0, 0], coins: 75, bestScore: 900, bestStreak: 6, ownedGloves: { classic: true, frost: true }, equippedGlove: 'frost', tutDone: true };
  const s = PC.loadSave(old);
  assert.deepEqual([s.unlocked, s.stars, s.coins, s.bestScore, s.bestStreak, s.equippedGlove, s.tutDone], [2, [3, 2, 0, 0, 0], 75, 900, 6, 'frost', true]);
  const bad = PC.loadSave({ unlocked: 99, stars: 'x', coins: -5, ownedGloves: [], equippedGlove: 'lava' });
  assert.deepEqual([bad.unlocked, bad.coins, bad.equippedGlove], [4, 0, 'classic']);
  assert.deepEqual(PC.loadSave('junk'), PC.newSave());
  assert.equal(PC.loadSave({ stars: [1, 0, 0, 0, 0] }).unlocked, 1, 'a star opens the next team');
});

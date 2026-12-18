// عبور الطريق rules without a browser: the world's rows, hops and trees, cars, rivers with
// logs, pads and turtles, trains with a warning, the hawk, coins and power-ups, combos,
// missions, characters, the prize machine and old saves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const RH = require('../../games/road-hopper/engine.js');
const source = fs.readFileSync(new URL('../../games/road-hopper/engine.js', import.meta.url), 'utf8');
const DT = 1 / 60;
const run = (w, s) => { for (let i = 0; i < Math.round(s * 60); i++) RH.step(w, DT); };
const land = w => run(w, RH.HOP + 0.02);
// replace row n with a lane of one kind
function lane(w, n, type, extra = {}) {
  RH.ensure(w, n + 2);
  const row = Object.assign({ n, type, items: [], coins: [], block: {} }, extra);
  w.rows[n] = row;
  return row;
}

test('the engine is pure and the same seed builds the same world', () => {
  assert.doesNotMatch(source, /Math\.random|document\.|window\.|Kit\./);
  const a = RH.create(9, 0.4), b = RH.create(9, 0.4);
  RH.ensure(a, 200); RH.ensure(b, 200);
  assert.deepEqual(a.rows.map(r => r.type), b.rows.map(r => r.type));
});

test('the world starts on grass, mixes every kind of lane, and always leaves a way on', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const w = RH.create(seed, 0.5);
    RH.ensure(w, 400);
    assert.deepEqual(w.rows.slice(0, 4).map(r => r.type), ['grass', 'grass', 'grass', 'grass']);
    const kinds = new Set(w.rows.map(r => r.type));
    for (const k of ['grass', 'road', 'river', 'rail']) assert.ok(kinds.has(k), `seed ${seed} has ${k}`);
    let run = 0;
    for (const r of w.rows) {
      run = r.type === 'grass' ? 0 : run + 1;
      assert.ok(run <= 6, 'a grass rest row comes at least every 7 rows');
      if (r.type === 'grass') assert.ok(Object.keys(r.block).length <= 6, 'trees never fill a row');
      if (r.pads) assert.ok(r.items.length >= 1);
    }
  }
});

test('hops move one cell; trees, the edges and the start block; a hop pressed mid-hop waits its turn', () => {
  const w = RH.create(3, 0.4);
  lane(w, 1, 'grass', { block: { 1: 'tree' } });
  assert.equal(RH.hop(w, 'down'), false, 'nothing behind the start');
  assert.equal(RH.hop(w, 'up'), true);
  assert.equal(RH.hop(w, 'right'), false, 'mid-hop: queued');
  land(w);
  assert.deepEqual([w.hero.row, w.best], [1, 1]);
  land(w);
  assert.equal(w.hero.x, 0, 'the tree at x 1 blocked the queued hop');
  w.hero.x = 4;
  assert.equal(RH.hop(w, 'right'), false, 'the edge');
  assert.ok(w.ev.some(e => e.type === 'bump'));
});

test('a car hits the hero standing in its way; a shield takes one hit', () => {
  const w = RH.create(4, 0.4);
  lane(w, 1, 'road', { dir: 1, speed: 3, items: [{ x0: 4, len: 1.1, kind: 'car', color: 0 }] });
  RH.hop(w, 'up'); land(w);
  run(w, 5);
  assert.equal(w.hero.dead, 'car');
  const s = RH.create(4, 0.4);
  lane(s, 1, 'road', { dir: 1, speed: 3, items: [{ x0: 4, len: 1.1, kind: 'car', color: 0 }] });
  s.hero.shield = true;
  RH.hop(s, 'up'); land(s);
  run(s, 1.6);
  assert.equal(s.hero.dead, null);
  assert.equal(s.hero.shield, false);
  assert.ok(s.ev.some(e => e.type === 'shield'));
});

test('rivers: water drowns, a pad holds, a log carries the hero, and the edge sweeps it away', () => {
  const w = RH.create(5, 0.4);
  lane(w, 1, 'river', { dir: 0, speed: 0, pads: true, items: [{ x0: 1, len: 0.9, kind: 'pad' }] });
  RH.hop(w, 'up'); land(w);
  assert.equal(w.hero.dead, 'water');
  const p = RH.create(5, 0.4);
  lane(p, 1, 'river', { dir: 0, speed: 0, pads: true, items: [{ x0: 0, len: 0.9, kind: 'pad' }] });
  RH.hop(p, 'up'); land(p); run(p, 2);
  assert.equal(p.hero.dead, null);
  const l = RH.create(5, 0.4);
  // a log moving right whose middle is under the hero now
  lane(l, 1, 'river', { dir: 1, speed: 1.5, items: [{ x0: 7.5 - 1.5 * (RH.HOP + 0.02), len: 3, kind: 'log' }] });
  RH.hop(l, 'up'); land(l);
  assert.equal(l.hero.dead, null);
  const x0 = l.hero.x;
  run(l, 1);
  assert.ok(l.hero.x > x0 + 1.3, 'carried along');
  assert.equal(l.stats.logs, 1);
  run(l, 4);
  assert.equal(l.hero.dead, 'edge');
});

test('turtles dive now and then, and a hero on one when it dives falls in', () => {
  const w = RH.create(6, 0.4);
  lane(w, 1, 'river', { dir: 0.0001, speed: 0.0001, items: [{ x0: 7.5, len: 2.2, kind: 'turtle', phase: 0 }] });
  RH.hop(w, 'up'); land(w);
  assert.equal(w.hero.dead, null);
  run(w, 4.5);
  assert.equal(w.hero.dead, 'water');
});

test('a train comes after its warning light and hits the hero on the rails', () => {
  const w = RH.create(7, 0.4);
  const row = lane(w, 1, 'rail', { dir: 1, period: 6, offset: 6 - 2, trainLen: 8, speed: 26 });
  assert.equal(RH.train(row, 0).warn, false);
  assert.equal(RH.train(row, 0.8).warn, true, 'the light comes on first');
  assert.equal(RH.train(row, 0.8).x, null, 'before the train');
  RH.hop(w, 'up'); land(w);
  run(w, 2.6);
  assert.equal(w.hero.dead, 'train');
});

test('the hawk warns after 5 idle seconds and comes at 8; a new row sends it away', () => {
  const w = RH.create(8, 0.4);
  run(w, 4.9);
  assert.equal(RH.hawk(w), 0);
  run(w, 1.5);
  assert.ok(RH.hawk(w) > 0);
  RH.hop(w, 'up'); land(w);
  assert.equal(RH.hawk(w), 0);
  run(w, 8.1);
  assert.equal(w.hero.dead, 'hawk');
});

test('coins, the magnet, the shield and the rocket', () => {
  const w = RH.create(9, 0.4);
  lane(w, 1, 'grass', { coins: [{ x: 0, kind: 'coin' }] });
  lane(w, 2, 'grass', { coins: [{ x: 0, kind: 'magnet' }, { x: 2, kind: 'coin' }] });
  lane(w, 3, 'grass', { coins: [{ x: -2, kind: 'coin' }] });
  RH.hop(w, 'up'); land(w);
  assert.equal(w.coins, 1);
  RH.hop(w, 'up'); land(w); run(w, 0.1);
  assert.ok(w.hero.magnet > 0);
  assert.equal(w.coins, 3, 'the magnet pulls coins nearby');
  const r = RH.create(9, 0.4);
  lane(r, 1, 'grass', { coins: [{ x: 0, kind: 'rocket' }] });
  RH.hop(r, 'up'); land(r);
  assert.ok(r.hero.rocket > 0);
  run(r, 1.3);
  assert.ok(r.hero.row >= 1 + RH.ROCKET_ROWS);
  assert.equal(RH.row(r, r.hero.row).type, 'grass', 'the rocket lands on grass');
  assert.equal(r.best, r.hero.row);
});

test('quick forward hops build a combo; every 10 pays 2 coins', () => {
  const w = RH.create(10, 0.4);
  for (let n = 1; n <= 12; n++) lane(w, n, 'grass');
  for (let i = 0; i < 10; i++) { RH.hop(w, 'up'); land(w); }
  assert.equal(w.combo, 10);
  assert.equal(w.coins, 2);
  run(w, 1); RH.hop(w, 'up');
  assert.equal(w.combo, 1, 'a pause breaks the combo');
});

test('the careful pilot gets well into the world', () => {
  let total = 0;
  for (const seed of [11, 12, 13, 14, 15]) {
    const w = RH.create(seed, 0.3);
    for (let f = 0; f < 60 * 90 && !w.hero.dead; f++) { const d = RH.pilot(w); if (d) RH.hop(w, d); RH.step(w, DT); }
    total += w.best;
  }
  assert.ok(total / 5 >= 20, `the pilot averages ${total / 5} rows`);
});

test('missions: three different ones with words and rewards', () => {
  const r = RH.rng(1), have = [];
  for (let i = 0; i < 3; i++) have.push(RH.newMission(r, have, 0));
  assert.equal(new Set(have.map(m => m.t)).size, 3);
  for (const m of have) { assert.match(RH.missionText(m), /\d/); assert.ok(m.rw >= 15); }
  for (let i = 0; i < 40; i++) {
    const hard = RH.newMission(r, [], 4);
    assert.ok(hard.n >= RH.MISSIONS[hard.t].sizes[0], 'later missions ask for more');
  }
});

test('old saves: the one record and the older separate keys load; odd values fall back', () => {
  const rec = { v: 1, best: 57, coins: 230, owned: ['chick', 'frog', 'nope'], sel: 'frog', stats: { games: 9, splash: 4, hops: 400, coinsAll: 300 }, missions: [{ t: 'roads', n: 10, p: 4, rw: 25 }], giftAt: 5, seen: { frog: 1 } };
  const s = RH.loadSave(rec);
  assert.deepEqual([s.best, s.coins, s.owned, s.sel, s.stats.splash, s.missions.length], [57, 230, ['chick', 'frog'], 'frog', 4, 1]);
  const legacy = { best: 12, coins: 40, owned: ['chick', 'cat'], sel: 'cat' };
  const l = RH.loadSave(null, k => legacy[k]);
  assert.deepEqual([l.best, l.coins, l.sel], [12, 40, 'cat']);
  const bad = RH.loadSave({ v: 1, best: -3, coins: 'x', owned: 'chick', sel: 'robot', missions: [{ t: 'nope', n: 3 }] });
  assert.deepEqual([bad.best, bad.coins, bad.owned, bad.sel, bad.missions], [0, 0, ['chick'], 'chick', []]);
});

test('characters: the gold chick at 100 rows, the duck after 10 splashes, the machine for coins', () => {
  const s = RH.newSave();
  assert.deepEqual(RH.earned(s), []);
  s.best = 100; s.stats.splash = 10;
  assert.deepEqual(RH.earned(s).map(c => c.id), ['gold', 'duck']);
  assert.equal(RH.pull(s, RH.rng(2)), null, 'no coins');
  s.coins = 250;
  const c = RH.pull(s, RH.rng(2));
  assert.equal(c.src, 'machine');
  assert.ok(s.owned.includes(c.id));
  assert.equal(s.coins, 150);
  assert.equal(RH.machineLeft(s).length, 12, '13 machine characters, one now won');
});
